// config.ts validates the environment when it is first imported, so set dummy values first.
process.env.FLAIR_CLIENT_ID ??= "test-client";
process.env.FLAIR_CLIENT_SECRET ??= "test-secret";
process.env.FLAIR_API_BASE_URL ??= "https://api.flair.example";
process.env.FLAIR_RETRY_MAX ??= "2";
process.env.FLAIR_RETRY_BASE_MS ??= "1";
process.env.LOG_LEVEL ??= "silent";
