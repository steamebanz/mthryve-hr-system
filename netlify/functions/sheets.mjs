import { getStore } from '@netlify/blobs';
import { OAuth2Client } from 'google-auth-library';
import adapter from './lib/sheets-adapter.js';

export default adapter.createFunction({ env: process.env, getStore, OAuth2Client, fetch });
