export interface SourceExcerpt {
  document_id: number
  document_filename: string
  page_number: number | null
  similarity: number
  excerpt: string
}

export interface StudyChatResponse {
  question: string
  answer: string
  model: string
  /** True only when a language model wrote `answer`. */
  used_llm: boolean
  /** One plain sentence about why none did, or what was left out. */
  notice: string | null
  /** The level a model was asked to write for. */
  level_name: string | null
  sources: SourceExcerpt[]
  prompt: string
}
