import { dueInstant, localMinute, nextReminder } from '../domain/care-time';
import type { Observation } from '../domain/observation';

type Care = {
  id: string;
  kind: string;
  at: string;
  title: string;
  notes: string;
  dueAt: string | null;
  observation?: Observation;
  weightKg?: number;
  bcs?: number;
  repeatDays?: number;
  supersedes?: string;
  correctionReason?: string;
};
type Attachment = { id: string; careId: string; name: string; size: number };
type Snapshot = { version: string; care: Care[]; attachments: Attachment[] };

// One controller per page. Its draft survives a tab change, but is never cached offline.
export class CareJournal {
  records = $state<Care[]>([]);
  attachments = $state<Attachment[]>([]);
  private version = '';
  private epoch = 0;

  deleting = $state<string | null>(null);
  deleteReason = $state('');
  attachmentCare = $state('');
  attachmentFiles = $state<FileList | undefined>(undefined);
  uploading = $state(false);

  saving = $state(false);
  correction = $state<Care | null>(null);
  correctionReason = $state('');
  staleCorrection = $derived(!!this.correction && !this.records.some(r => r.id === this.correction?.id));
  kind = $state('grooming');
  title = $state('');
  notes = $state('');
  value = $state('');
  due = $state('');
  repeatDays = $state<number | undefined>(undefined);
  observation = $state<Observation>({});

  constructor(
    private request: typeof fetch,
    private reportError: (message: string) => void
  ) {}

  // A household load and a version-driven refresh share the same stale-response guard.
  beginRefresh() {
    return ++this.epoch;
  }

  async apply(response: Response, epoch: number) {
    if (!response.ok) throw Error('Unable to refresh care history');
    const snapshot: Snapshot = await response.json();
    if (epoch !== this.epoch) return;
    this.version = snapshot.version;
    this.records = snapshot.care;
    this.attachments = snapshot.attachments;
    if (this.attachmentCare && !this.records.some(r => r.id === this.attachmentCare)) {
      this.attachmentCare = '';
      this.attachmentFiles = undefined;
    }
    if (this.deleting && !this.attachments.some(a => a.id === this.deleting)) {
      this.deleting = null;
      this.deleteReason = '';
    }
  }

  async sync(version: string | null) {
    if (!version || version === this.version || this.saving || this.uploading) return;
    const epoch = this.beginRefresh();
    await this.apply(await this.request('/api/care?view=journal'), epoch);
  }

  resetAfterRetention() {
    this.epoch++;
    this.version = '';
    this.clearDraft();
    this.records = [];
    this.attachments = [];
    this.attachmentCare = '';
    this.attachmentFiles = undefined;
    this.deleting = null;
    this.deleteReason = '';
  }

  async removeDocument(id: string) {
    this.epoch++;
    try {
      const res = await this.request('/api/attachments/' + id, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: this.deleteReason })
      });
      if (!res.ok) throw Error('Deletion rejected');
      const list = await this.request('/api/attachments');
      if (list.ok) {
        this.attachments = await list.json();
        this.epoch++;
      }
      this.deleting = null;
      this.deleteReason = '';
    } catch (e) {
      this.reportError(String(e));
    }
  }

  async uploadAttachment() {
    const file = this.attachmentFiles?.[0];
    if (!file || !this.attachmentCare || this.uploading) return;
    this.uploading = true;
    this.epoch++;
    try {
      const body = new FormData();
      body.set('careId', this.attachmentCare);
      body.set('file', file);
      const res = await this.request('/api/attachments', { method: 'POST', body });
      if (!res.ok) throw Error('Attachment rejected');
      this.attachments = await res.json();
      this.attachmentFiles = undefined;
    } catch (e) {
      this.reportError(String(e));
    } finally {
      this.uploading = false;
    }
  }

  edit(record: Care, zone: string) {
    this.observation = { ...record.observation };
    this.correction = record;
    this.correctionReason = '';
    this.kind = record.kind;
    this.title = record.title;
    this.notes = record.notes;
    this.value = String(record.weightKg ?? record.bcs ?? '');
    this.repeatDays = record.repeatDays;
    this.due = record.dueAt ? localMinute(record.dueAt, zone) : '';
  }

  clearDraft() {
    this.observation = {};
    this.correction = null;
    this.correctionReason = '';
    this.title = '';
    this.notes = '';
    this.value = '';
    this.due = '';
    this.repeatDays = undefined;
  }

  completeRecurring(record: Care, zone: string) {
    if (!record.repeatDays || !record.dueAt) return;
    this.clearDraft();
    this.kind = record.kind;
    this.title = record.title;
    this.notes = record.notes;
    this.repeatDays = record.repeatDays;
    this.due = nextReminder(record.dueAt, record.repeatDays, zone);
  }

  private entry(zone: string) {
    const prior = this.correction;
    // Preserve the original instant for unchanged wall times, including repeated hours.
    const unchanged = prior?.dueAt && this.due === localMinute(prior.dueAt, zone);
    return {
      id: crypto.randomUUID(),
      kind: this.kind,
      at: prior?.at ?? new Date().toISOString(),
      title: this.title,
      notes: this.notes,
      dueAt: unchanged ? prior.dueAt : this.due ? dueInstant(this.due, zone) : null,
      ...(prior ? { supersedes: prior.id, correctionReason: this.correctionReason } : {}),
      ...(this.repeatDays !== undefined ? { repeatDays: this.repeatDays } : {}),
      ...(this.kind === 'observation' ? { observation: this.observation } : {}),
      ...(this.kind === 'weight' ? { weightKg: Number(this.value) } : {}),
      ...(this.kind === 'bcs' ? { bcs: Number(this.value) } : {})
    };
  }

  async save(zone: string) {
    if (this.saving || this.staleCorrection) return;
    this.saving = true;
    this.epoch++;
    try {
      const entry = this.entry(zone);
      const send = (ack = '') => this.request('/api/care', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(ack ? { 'X-Confirm-Record': ack } : {}) },
        body: JSON.stringify(entry)
      });
      let res = await send();
      if (res.status === 409) {
        const prior = await res.json();
        const when = new Date(prior.at).toLocaleString(undefined, { timeZone: zone });
        if (!window.confirm('Possible duplicate. ' + entry.title + ' was also recorded at ' + when +
          ' (' + zone + '). Save this separate record?')) return;
        res = await send(prior.id);
      }
      if (!res.ok) throw Error(res.status === 409
        ? 'A newer record exists. Review before saving again.' : 'Invalid care entry');
      this.records = await res.json();
      this.epoch++;
      this.clearDraft();
    } catch (e) {
      this.reportError(String(e));
    } finally {
      this.saving = false;
    }
  }
}
