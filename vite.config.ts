import {buildVersion} from './scripts/build-version.mjs';
import adapter from '@sveltejs/adapter-node';
import {vitePreprocess} from '@sveltejs/vite-plugin-svelte';
import {sveltekit} from '@sveltejs/kit/vite';
import {defineConfig} from 'vitest/config';
export default defineConfig({plugins:[sveltekit({adapter:adapter(),version:{name:buildVersion()},preprocess:vitePreprocess()})],test:{include:['src/**/*.test.ts']}});
