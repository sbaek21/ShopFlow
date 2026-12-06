import "dotenv/config";

import { scheduleRollups } from "./modules/analytics/rollup";
import { initSearch } from "./modules/search/search.service";
import app from "./app";

const PORT = process.env.PORT ?? 3000;

app.listen(PORT, () => {
	// eslint-disable-next-line no-console
	console.log(`Server running on port ${PORT}`);
	// Build the search index in the background: keyword search is ready in
	// milliseconds, semantic search once the embedding model has loaded.
	void initSearch();
	// Refresh today's analytics rollups every 15 minutes
	scheduleRollups();
});
