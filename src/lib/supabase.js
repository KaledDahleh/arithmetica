import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = "https://owibxvfiddkzawlwovnz.supabase.co";
const SUPABASE_KEY = "sb_publishable_io6NVfqZHvdXgkObR4xenw_Qhjjo1x-";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
