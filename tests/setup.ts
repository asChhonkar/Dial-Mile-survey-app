import { config } from "dotenv";
import { resolve } from "node:path";

// Load .env.local (Supabase URL + secret key, salt, limits) for integration tests.
config({ path: resolve(process.cwd(), ".env.local"), quiet: true });
