/**
 * AegisMed RAG - Frontend Application Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const apiWarningBanner = document.getElementById('api-warning-banner');
    const uploadZone = document.getElementById('upload-zone');
    const fileInput = document.getElementById('file-input');
    const uploadProgressContainer = document.getElementById('upload-progress-container');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    const documentList = document.getElementById('document-list');
    const noDocsMessage = document.getElementById('no-docs-message');
    
    const messageFeed = document.getElementById('message-feed');
    const welcomeScreen = document.getElementById('welcome-screen');
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    const typingIndicator = document.getElementById('typing-indicator');
    const clearChatBtn = document.getElementById('clear-chat-btn');
    
    const citationModal = document.getElementById('citation-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const modalDocName = document.getElementById('modal-doc-name');
    const modalPageNum = document.getElementById('modal-page-num');
    const modalContent = document.getElementById('modal-content');

    // State
    let isApiKeyConfigured = true;
    let indexedDocs = [];
    let currentCitations = []; // Temporary cache of retrieved citations from the last response

    // Configure marked options
    if (typeof marked !== 'undefined') {
        marked.setOptions({
            breaks: true,
            gfm: true
        });
    }

    // Initialize
    checkConfigStatus();
    loadDocuments();
    setupEventListeners();

    // ==============================================================================
    // API Services
    // ==============================================================================

    async function checkConfigStatus() {
        try {
            const response = await fetch('/api/config-status');
            const data = await response.json();
            isApiKeyConfigured = data.api_key_configured;
            
            if (!isApiKeyConfigured) {
                apiWarningBanner.classList.remove('hidden');
            } else {
                apiWarningBanner.classList.add('hidden');
            }
        } catch (error) {
            console.error('Error checking API status:', error);
        }
    }

    async function loadDocuments() {
        try {
            const response = await fetch('/api/documents');
            if (!response.ok) throw new Error('Failed to fetch documents');
            
            indexedDocs = await response.json();
            renderDocuments();
        } catch (error) {
            console.error('Error loading documents:', error);
        }
    }

    async function uploadFile(file) {
        if (!isApiKeyConfigured) {
            alert('Cannot upload document. Please configure your OpenAI API Key first.');
            return;
        }

        const formData = new FormData();
        formData.append('file', file);

        // Show progress UI
        uploadProgressContainer.classList.remove('hidden');
        progressFill.style.width = '10%';
        progressText.textContent = 'Uploading PDF...';

        try {
            // Simulate progress animation for a smoother user experience
            const interval = setInterval(() => {
                const currentWidth = parseFloat(progressFill.style.width);
                if (currentWidth < 85) {
                    progressFill.style.width = `${currentWidth + 15}%`;
                    if (currentWidth > 50) progressText.textContent = 'Analyzing and chunking...';
                }
            }, 300);

            const response = await fetch('/api/upload', {
                method: 'POST',
                body: formData
            });

            clearInterval(interval);
            
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'Failed to upload document');
            }

            progressFill.style.width = '100%';
            progressText.textContent = 'Indexing complete!';
            
            setTimeout(() => {
                uploadProgressContainer.classList.add('hidden');
                progressFill.style.width = '0%';
            }, 1500);

            // Reload documents
            loadDocuments();
        } catch (error) {
            console.error('Upload error:', error);
            progressText.textContent = 'Indexing failed!';
            progressFill.style.backgroundColor = 'var(--danger)';
            
            setTimeout(() => {
                uploadProgressContainer.classList.add('hidden');
                progressFill.style.width = '0%';
                progressFill.style.backgroundColor = ''; // Reset to gradient
                alert(`Error: ${error.message}`);
            }, 2500);
        }
    }

    async function submitQuery(queryText) {
        if (!isApiKeyConfigured) {
            appendMessage('bot', 'AegisMed RAG is not configured yet. Please supply a valid `OPENAI_API_KEY` in the environment configuration (`.env`).');
            return;
        }

        // Hide welcome screen if it's visible
        welcomeScreen.classList.add('hidden');

        // Append User Message to UI
        appendMessage('user', queryText);
        
        // Show loading state
        typingIndicator.classList.remove('hidden');
        scrollToBottom();

        try {
            const response = await fetch('/api/query', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: queryText })
            });

            typingIndicator.classList.add('hidden');

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || 'Service processing failed.');
            }

            const data = await response.json();
            
            // Append Bot Message to UI
            appendMessage('bot', data.answer, data.citations);
        } catch (error) {
            typingIndicator.classList.add('hidden');
            appendMessage('bot', `**Error processing query**: ${error.message}. Please verify that you have uploaded document contexts and that your API keys are valid.`);
        }
        
        scrollToBottom();
    }

    // ==============================================================================
    // UI Rendering Functions
    // ==============================================================================

    function renderDocuments() {
        documentList.innerHTML = '';
        
        if (indexedDocs.length === 0) {
            noDocsMessage.classList.remove('hidden');
            return;
        }

        noDocsMessage.classList.add('hidden');
        
        indexedDocs.forEach(doc => {
            const card = document.createElement('div');
            card.className = 'document-card';
            
            card.innerHTML = `
                <div class="doc-icon-container">
                    <i data-lucide="file-text"></i>
                </div>
                <div class="doc-details">
                    <h4 class="doc-name" title="${doc.filename}">${doc.filename}</h4>
                    <div class="doc-meta">
                        <span>${doc.total_pages} Pages</span>
                        <span>•</span>
                        <span>${doc.chunks} Chunks</span>
                    </div>
                </div>
                <span class="doc-status-badge">Ready</span>
            `;
            
            documentList.appendChild(card);
        });

        // Re-initialize Lucide icons in new cards
        lucide.createIcons();
    }

    function appendMessage(sender, text, citations = []) {
        const bubble = document.createElement('div');
        bubble.className = `message-bubble ${sender}`;

        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        avatar.innerHTML = sender === 'user' 
            ? '<i data-lucide="user"></i>' 
            : '<i data-lucide="activity"></i>';

        const wrapper = document.createElement('div');
        wrapper.className = 'message-content-wrapper';

        const body = document.createElement('div');
        body.className = 'message-body';
        
        // Render markdown if assistant, else text
        if (sender === 'bot' && typeof marked !== 'undefined') {
            body.innerHTML = marked.parse(text);
        } else {
            body.textContent = text;
        }

        wrapper.appendChild(body);

        // Render Citations list if present
        if (sender === 'bot' && citations && citations.length > 0) {
            const citationsContainer = document.createElement('div');
            citationsContainer.className = 'citations-container';
            
            citationsContainer.innerHTML = `
                <div class="citations-header">
                    <i data-lucide="bookmark"></i>
                    <span>Sources & Context (${citations.length})</span>
                </div>
                <div class="citations-list"></div>
            `;
            
            const listContainer = citationsContainer.querySelector('.citations-list');
            
            // Deduplicate citations for cleaner visual pills (by file name and page)
            const seen = new Set();
            const uniqueCitations = [];
            
            citations.forEach((cit, idx) => {
                const key = `${cit.source}-p${cit.page}`;
                // Keep all citations internally to view content, but group pills nicely
                uniqueCitations.push({ ...cit, index: idx });
            });

            uniqueCitations.forEach(cit => {
                const pill = document.createElement('div');
                pill.className = 'citation-pill';
                pill.innerHTML = `
                    <i data-lucide="file-digit"></i>
                    <span>${cit.source} (p. ${cit.page})</span>
                `;
                
                pill.addEventListener('click', () => {
                    showCitationModal(cit.source, cit.page, cit.content);
                });
                
                listContainer.appendChild(pill);
            });

            wrapper.appendChild(citationsContainer);
        }

        bubble.appendChild(avatar);
        bubble.appendChild(wrapper);
        messageFeed.appendChild(bubble);

        lucide.createIcons();
        scrollToBottom();
    }

    function showCitationModal(source, page, content) {
        modalDocName.innerHTML = `<i data-lucide="file-text"></i> ${source}`;
        modalPageNum.innerHTML = `<i data-lucide="book-open"></i> Page ${page}`;
        modalContent.textContent = content;
        
        citationModal.classList.remove('hidden');
        lucide.createIcons();
    }

    function scrollToBottom() {
        messageFeed.scrollTop = messageFeed.scrollHeight;
    }

    // ==============================================================================
    // Event Listeners Setup
    // ==============================================================================

    function setupEventListeners() {
        // Drag and drop zone interactions
        uploadZone.addEventListener('click', () => fileInput.click());
        
        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                uploadFile(e.target.files[0]);
            }
        });

        ['dragenter', 'dragover'].forEach(eventName => {
            uploadZone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                uploadZone.classList.add('dragover');
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            uploadZone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
                uploadZone.classList.remove('dragover');
            }, false);
        });

        uploadZone.addEventListener('drop', (e) => {
            const dt = e.dataTransfer;
            const files = dt.files;
            if (files.length > 0 && files[0].type === 'application/pdf') {
                uploadFile(files[0]);
            } else {
                alert('Please upload a PDF document.');
            }
        });

        // Chat Form Submission
        chatForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const queryText = chatInput.value.trim();
            if (!queryText) return;
            
            chatInput.value = '';
            submitQuery(queryText);
        });

        // Suggestion Card Clicks
        document.querySelectorAll('.suggestion-card').forEach(card => {
            card.addEventListener('click', () => {
                const queryText = card.getAttribute('data-query');
                submitQuery(queryText);
            });
        });

        // Clear Chat History
        clearChatBtn.addEventListener('click', () => {
            // Remove all message bubbles except welcome screen
            const bubbles = messageFeed.querySelectorAll('.message-bubble');
            bubbles.forEach(bubble => bubble.remove());
            welcomeScreen.classList.remove('hidden');
        });

        // Modal Close triggers
        closeModalBtn.addEventListener('click', () => {
            citationModal.classList.add('hidden');
        });

        citationModal.addEventListener('click', (e) => {
            if (e.target === citationModal) {
                citationModal.classList.add('hidden');
            }
        });
    }
});
