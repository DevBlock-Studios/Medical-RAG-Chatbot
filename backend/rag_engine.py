import os
from typing import Dict, List, Any
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_openai import OpenAIEmbeddings, ChatOpenAI
from langchain_community.vectorstores import Chroma
from backend.config import settings

class RAGEngine:
    """
    Core RAG class wrapping PDF chunking, embedding generation, 
    Chroma DB persistence, similarity search, and QA generation with citations.
    """
    def __init__(self):
        self.api_key_configured = bool(settings.openai_api_key)
        self.embeddings = None
        self.vectorstore = None
        self.llm = None
        
        if self.api_key_configured:
            self.embeddings = OpenAIEmbeddings(
                openai_api_key=settings.openai_api_key,
                model=settings.embedding_model
            )
            self.vectorstore = Chroma(
                persist_directory=settings.db_dir,
                embedding_function=self.embeddings
            )
            self.llm = ChatOpenAI(
                openai_api_key=settings.openai_api_key,
                model=settings.llm_model,
                temperature=settings.llm_temperature
            )

    def check_config(self):
        """Raises ValueError if OpenAI API key is missing."""
        if not self.api_key_configured:
            raise ValueError(
                "OpenAI API Key is missing. Please configure your 'OPENAI_API_KEY' in the '.env' file."
            )

    def ingest_pdf(self, file_path: str, filename: str) -> int:
        """
        Loads a PDF file, splits it into chunks with metadata,
        and saves it in the Chroma vector database.
        """
        self.check_config()
        
        # Load document
        loader = PyPDFLoader(file_path)
        pages = loader.load()
        
        # Normalize metadata source field to just the filename (no local path)
        for page in pages:
            page.metadata["source"] = filename
            
        # Split text into chunks
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=settings.chunk_size,
            chunk_overlap=settings.chunk_overlap
        )
        chunks = text_splitter.split_documents(pages)
        
        # Re-initialize vectorstore if needed
        if not self.vectorstore:
            self.vectorstore = Chroma(
                persist_directory=settings.db_dir,
                embedding_function=self.embeddings
            )
            
        # Add to vector store
        self.vectorstore.add_documents(chunks)
        return len(chunks)

    def get_indexed_documents(self) -> List[Dict[str, Any]]:
        """
        Queries the Chroma database to identify documents that are already indexed,
        summarizing page count and chunk count.
        """
        if not self.api_key_configured or not os.path.exists(settings.db_dir):
            return []
            
        if not self.vectorstore:
            try:
                self.vectorstore = Chroma(
                    persist_directory=settings.db_dir,
                    embedding_function=self.embeddings
                )
            except Exception:
                return []
                
        try:
            # Query Chroma for all elements
            data = self.vectorstore.get()
            metadatas = data.get("metadatas", [])
            
            if not metadatas:
                return []
                
            docs_dict = {}
            for meta in metadatas:
                if meta and "source" in meta:
                    source = meta["source"]
                    page = meta.get("page", 0) + 1
                    if source not in docs_dict:
                        docs_dict[source] = {"pages": set(), "chunks_count": 0}
                    docs_dict[source]["pages"].add(page)
                    docs_dict[source]["chunks_count"] += 1
            
            result = []
            for name, info in docs_dict.items():
                result.append({
                    "filename": name,
                    "total_pages": len(info["pages"]),
                    "chunks": info["chunks_count"]
                })
            return result
        except Exception as e:
            print(f"Error fetching indexed documents: {e}")
            return []

    def query(self, query_text: str) -> Dict[str, Any]:
        """
        Runs the RAG flow: similarity search for context chunks,
        compilation of contextual LLM prompt, and generation of response with sources.
        """
        self.check_config()
        
        if not self.vectorstore:
            self.vectorstore = Chroma(
                persist_directory=settings.db_dir,
                embedding_function=self.embeddings
            )
            
        # Check if vectorstore actually has documents
        indexed_docs = self.get_indexed_documents()
        if not indexed_docs:
            return {
                "answer": "No medical documents have been uploaded to the database yet. Please upload a medical PDF document first.",
                "citations": []
            }
            
        # Retrieve top k documents
        docs = self.vectorstore.similarity_search(query_text, k=4)
        
        # Build prompt context
        context_parts = []
        for i, doc in enumerate(docs):
            source = doc.metadata.get("source", "Unknown")
            page = doc.metadata.get("page", 0) + 1
            context_parts.append(
                f"[Source {i+1}] Document: {source}, Page: {page}\nContent:\n{doc.page_content}"
            )
            
        context_str = "\n\n---\n\n".join(context_parts)
        
        # Construct RAG Prompt
        prompt = f"""You are a professional, expert medical AI assistant. Your task is to answer the user's question accurately using only the provided medical context.

For each fact or piece of information you include in your answer, you MUST cite the source document name and page number in brackets (e.g. [guidelines.pdf, p. 12] or [Source 1]). Use the document filename and page number for citations: [filename.pdf, p. X].
If multiple sources support a claim, list them consecutively (e.g. [doc1.pdf, p. 5][doc2.pdf, p. 12]).
If the context does not contain the information required to answer the question, state that the provided medical documents do not contain the answer. Do not use outside knowledge.

Provided Context:
---
{context_str}
---

Question: {query_text}

Answer:"""

        messages = [
            {"role": "system", "content": "You are a professional clinical assistant answering questions based solely on the provided medical references."},
            {"role": "user", "content": prompt}
        ]
        
        # Call LLM
        response = self.llm.invoke(messages)
        answer_text = response.content
        
        # Build citations lists
        citations = []
        for doc in docs:
            citations.append({
                "source": doc.metadata.get("source", "Unknown"),
                "page": doc.metadata.get("page", 0) + 1,
                "content": doc.page_content
            })
            
        return {
            "answer": answer_text,
            "citations": citations
        }
