import { USE_MOCKS } from '../config';
import { mockApi } from './mock';
import { supabaseApi } from './supabase';
import type { MobileApi } from './types';

export const api: MobileApi = USE_MOCKS ? mockApi : supabaseApi;
export type { MobileApi };
