export interface Embedder {
	readonly model: string;
	readonly dim: number;
	/** Returns one L2-normalized vector per input text. */
	embed(texts: string[]): Promise<Float32Array[]>;
}

export const DEFAULT_EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";

/**
 * Sentence embeddings with transformers.js (ONNX Runtime on CPU, int8-quantized
 * weights). The model is downloaded from the Hugging Face Hub on first use and
 * cached on disk. all-MiniLM-L6-v2 is ~23 MB quantized and produces 384-dim vectors.
 */
export async function createTransformersEmbedder(model = DEFAULT_EMBEDDING_MODEL): Promise<Embedder> {
	const { pipeline, env } = await import("@huggingface/transformers");
	env.cacheDir = process.env.MODEL_CACHE_DIR ?? ".cache/models";

	const extractor = await pipeline("feature-extraction", model, { dtype: "q8" });

	const embed = async (texts: string[]): Promise<Float32Array[]> => {
		const out: Float32Array[] = [];
		for (let i = 0; i < texts.length; i += 32) {
			// eslint-disable-next-line no-await-in-loop
			const tensor = await extractor(texts.slice(i, i + 32), { pooling: "mean", normalize: true });
			const [n, d] = tensor.dims as [number, number];
			const data = tensor.data as Float32Array;
			for (let r = 0; r < n; r++) {
				out.push(data.slice(r * d, (r + 1) * d));
			}
		}

		return out;
	};

	const [probe] = await embed(["dimension probe"]);

	return { model, dim: probe.length, embed };
}

/** Text that represents a product for embedding. */
export function productEmbeddingText(p: { name: string; category: string; description: string }): string {
	return `${p.name}. ${p.category}. ${p.description}`;
}
