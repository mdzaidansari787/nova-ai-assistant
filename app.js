
(() => {
  const $ = s => document.querySelector(s);

  const els = {
    loginScreen: $('#loginScreen'),
    loginForm: $('#loginForm'),
    passwordInput: $('#passwordInput'),
    loginError: $('#loginError'),
    sidebar: $('#sidebar'),
    sidebarScrim: $('#sidebarScrim'),
    openSidebar: $('#openSidebar'),
    closeSidebar: $('#closeSidebar'),
    appShell: $('#appShell'),
    newChatBtn: $('#newChatBtn'),
    newChatTopBtn: $('#newChatTopBtn'),
    conversationList: $('#conversationList'),
    clearHistoryBtn: $('#clearHistoryBtn'),
    allChatsBtn: $('#allChatsBtn'),
    savedChatsBtn: $('#savedChatsBtn'),
    themeBtn: $('#themeBtn'),
    helpBtn: $('#helpBtn'),
    helpDialog: $('#helpDialog'),
    closeHelp: $('#closeHelp'),
    logoutBtn: $('#logoutBtn'),
    connectionStatus: $('#connectionStatus'),
    welcomeView: $('#welcomeView'),
    messages: $('#messages'),
    chatArea: $('#chatArea'),
    topbarTitle: $('#topbarTitle'),
    messageInput: $('#messageInput'),
    sendBtn: $('#sendBtn'),
    attachBtn: $('#attachBtn'),
    fileInput: $('#fileInput'),
    attachmentPreview: $('#attachmentPreview'),
    webSearchBtn: $('#webSearchBtn'),
    deepResearchBtn: $('#deepResearchBtn'),
    imageGenBtn: $('#imageGenBtn'),
    micBtn: $('#micBtn'),
    modelSelect: $('#modelSelect'),
    toast: $('#toast')
  };

  const WORKER_URL =
    'https://nova-ai-brain.zaiduu1911.workers.dev/api/chat';

  const STORAGE_KEY = 'nova_conversations_v1';
  const THEME_KEY = 'nova_theme_v1';

  let conversations = loadConversations();
  let currentId = null;
  let pendingFiles = [];
  let sending = false;
  let speechRecognition = null;
  let toastTimer;

  function uid() {
    return Date.now().toString(36) +
      Math.random().toString(36).slice(2, 8);
  }

  function loadConversations() {
    try {
      const data = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || '[]'
      );
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function saveConversations() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(conversations.slice(0, 40))
      );
    } catch {
      showToast('Browser storage is full.');
    }
  }

  function activeConversation() {
    return conversations.find(c => c.id === currentId);
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => els.toast.classList.remove('show'),
      2600
    );
  }

  // CLOUDFARE WORKER CONNECTION
  async function api(url, options = {}) {
    if (url === '/api/config') {
      return { requiresPassword: false, apiReady: true };
    }

    if (
      url === '/api/session' ||
      url === '/api/login' ||
      url === '/api/logout'
    ) {
      return {};
    }

    if (url === '/api/chat') {
      const response = await fetch(WORKER_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: options.body || JSON.stringify({})
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error('Invalid response from Cloudflare.');
      }

      if (!response.ok) {
        throw new Error(
          data.error || data.message || 'AI request failed.'
        );
      }

      const answer =
        data.text ||
        data.response ||
        data.output_text ||
        data.result?.response ||
        data.result?.text ||
        '';

      if (!answer) {
        throw new Error(
          'Worker returned no answer. Check worker.js.'
        );
      }

      return {
        text: answer,
        id: data.id || null,
        images: data.images || [],
        sources: data.sources || [],
        model: data.model || 'Cloudflare Workers AI'
      };
    }

    throw new Error('Feature not available.');
  }

  async function init() {
    showApp();

    applyTheme(
      localStorage.getItem(THEME_KEY) || 'dark'
    );

    els.connectionStatus.textContent =
      'Cloudflare AI · Ready to test';

    renderConversationList();
    wireEvents();

    if (conversations.length) {
      openConversation(conversations[0].id);
    } else {
      startNewChat(false);
    }

    showToast('NOVA is ready!');
  }

  function showApp() {
    els.loginScreen.classList.add('hidden');
    els.appShell.classList.remove('hidden');
  }

  function startNewChat(focus = true) {
    currentId = uid();

    conversations.unshift({
      id: currentId,
      title: 'New chat',
      messages: [],
      starred: false,
      createdAt: Date.now()
    });

    saveConversations();
    renderConversationList();
    renderMessages();
    closeSidebar();

    if (focus) els.messageInput.focus();
  }

  function openConversation(id) {
    if (!conversations.some(c => c.id === id)) return;

    currentId = id;
    renderConversationList();
    renderMessages();
    closeSidebar();
  }

  function renderConversationList() {
    const filtered =
      els.savedChatsBtn.classList.contains('active')
        ? conversations.filter(c => c.starred)
        : conversations;

    els.conversationList.innerHTML = '';

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-history';
      empty.textContent = 'No conversations yet.';
      els.conversationList.append(empty);
      return;
    }

    filtered.slice(0, 40).forEach(c => {
      const row = document.createElement('div');
      row.className =
        `conversation-item${c.id === currentId ? ' selected' : ''}`;

      const name = document.createElement('span');
      name.className = 'conversation-name';
      name.textContent = c.title;

      const star = document.createElement('button');
      star.className = 'star-toggle';
      star.textContent = c.starred ? '★' : '☆';

      star.onclick = event => {
        event.stopPropagation();
        c.starred = !c.starred;
        saveConversations();
        renderConversationList();
      };

      row.append(name, star);
      row.onclick = () => openConversation(c.id);
      els.conversationList.append(row);
    });
  }

  function renderMessages() {
    const c = activeConversation();

    if (!c) return;

    els.topbarTitle.textContent = c.title;

    const hasMessages = c.messages.length > 0;

    els.welcomeView.classList.toggle('hidden', hasMessages);
    els.messages.classList.toggle('hidden', !hasMessages);
    els.messages.innerHTML = '';

    c.messages.forEach((m, i) => appendMessage(m, i, false));
    scrollToBottom();
  }

  function appendMessage(message, index, scroll = true) {
    const wrapper = document.createElement('article');
    wrapper.className = `message ${message.role}`;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent =
      message.role === 'assistant' ? 'N' : 'Y';

    const body = document.createElement('div');
    body.className = 'message-body';

    const meta = document.createElement('div');
    meta.className = 'message-meta';

    const who = document.createElement('strong');
    who.textContent =
      message.role === 'assistant' ? 'NOVA' : 'You';

    const time = document.createElement('span');
    time.textContent = message.time || '';

    meta.append(who, time);

    const content = document.createElement('div');
    content.className = 'message-content';

    if (message.role === 'assistant') {
      const raw = message.text || '';

      if (window.marked && window.DOMPurify) {
        content.innerHTML = window.DOMPurify.sanitize(
          window.marked.parse(raw, { breaks: true, gfm: true })
        );
      } else {
        content.textContent = raw;
      }
    } else {
      content.textContent = message.text || '(File attached)';
    }

    body.append(meta, content);

    if (message.role === 'assistant') {
      const actions = document.createElement('div');
      actions.className = 'message-actions';

      const copy = document.createElement('button');
      copy.textContent = 'Copy';
      copy.onclick = () => {
        navigator.clipboard.writeText(message.text || '');
        showToast('Copied!');
      };

      const speak = document.createElement('button');
      speak.textContent = 'Read aloud';
      speak.onclick = () => speakText(message.text || '');

      actions.append(copy, speak);
      body.append(actions);
    }

    wrapper.append(avatar, body);
    els.messages.append(wrapper);

    if (scroll) scrollToBottom();
  }

  function addTyping() {
    removeTyping();

    const div = document.createElement('article');
    div.className = 'message assistant';
    div.id = 'typingMessage';

    div.innerHTML =
      '<div class="message-avatar">N</div>' +
      '<div class="message-body">' +
      '<div class="message-meta"><strong>NOVA</strong>' +
      '<span>Thinking…</span></div>' +
      '<div class="typing-dots"><i></i><i></i><i></i></div>' +
      '</div>';

    els.messages.append(div);
    scrollToBottom();
  }

  function removeTyping() {
    $('#typingMessage')?.remove();
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      els.chatArea.scrollTop = els.chatArea.scrollHeight;
    });
  }

  function titleFrom(text) {
    const clean = (text || 'New chat')
      .replace(/\s+/g, ' ')
      .trim();

    return clean.length > 34
      ? clean.slice(0, 34) + '…'
      : clean;
  }

  async function sendMessage() {
    if (sending) return;

    const text = els.messageInput.value.trim();

    if (!text && !pendingFiles.length) return;

    let conversation = activeConversation();

    if (!conversation) {
      startNewChat(false);
      conversation = activeConversation();
    }

    sending = true;
    els.sendBtn.disabled = true;

    const userMessage = {
      role: 'user',
      text,
      time: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      })
    };

    conversation.messages.push(userMessage);

    if (conversation.title === 'New chat') {
      conversation.title = titleFrom(text);
    }

    els.messageInput.value = '';
    autoResize();

    els.welcomeView.classList.add('hidden');
    els.messages.classList.remove('hidden');

    appendMessage(userMessage, conversation.messages.length - 1);
    renderConversationList();
    addTyping();

    try {
      const result = await api('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text
        })
      });

      const assistantMessage = {
        role: 'assistant',
        text: result.text,
        time: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        })
      };

      conversation.messages.push(assistantMessage);

      appendMessage(
        assistantMessage,
        conversation.messages.length - 1
      );

      saveConversations();
      renderConversationList();

    } catch (error) {
      const errorMessage = {
        role: 'assistant',
        text: `NOVA error: ${error.message}`,
        time: ''
      };

      conversation.messages.push(errorMessage);
      appendMessage(errorMessage, conversation.messages.length - 1);
      saveConversations();

    } finally {
      removeTyping();
      sending = false;
      els.sendBtn.disabled = false;
      els.messageInput.focus();
    }
  }

  function autoResize() {
    els.messageInput.style.height = 'auto';
    els.messageInput.style.height =
      Math.min(els.messageInput.scrollHeight, 180) + 'px';
  }

  function applyTheme(theme) {
    document.body.classList.toggle(
      'light-theme',
      theme === 'light'
    );

    els.themeBtn.querySelector('.nav-tail').textContent =
      theme === 'light' ? 'Light' : 'Dark';

    localStorage.setItem(THEME_KEY, theme);
  }

  function closeSidebar() {
    els.sidebar.classList.remove('open');
    els.sidebarScrim.classList.remove('show');
  }

  function showSidebar() {
    els.sidebar.classList.add('open');
    els.sidebarScrim.classList.add('show');
  }

  function speakText(text) {
    if (!('speechSynthesis' in window)) {
      showToast('Read aloud is not supported.');
      return;
    }

    speechSynthesis.cancel();
    speechSynthesis.speak(
      new SpeechSynthesisUtterance(text.slice(0, 12000))
    );
  }

  async function readFiles(files) {
    pendingFiles = Array.from(files || []);

    if (pendingFiles.length > 4) {
      pendingFiles = pendingFiles.slice(0, 4);
      showToast('Maximum 4 files allowed.');
    }

    els.attachmentPreview.innerHTML = '';

    pendingFiles.forEach((file, i) => {
      const chip = document.createElement('div');
      chip.className = 'attachment-chip';
      chip.textContent = file.name;

      const remove = document.createElement('button');
      remove.textContent = '×';
      remove.onclick = () => {
        pendingFiles.splice(i, 1);
        renderAttachmentPreview();
      };

      chip.append(remove);
      els.attachmentPreview.append(chip);
    });

    els.attachmentPreview.classList.toggle(
      'hidden',
      pendingFiles.length === 0
    );
  }

  function renderAttachmentPreview() {
    els.attachmentPreview.innerHTML = '';
    els.attachmentPreview.classList.add('hidden');
    pendingFiles = [];
  }

  function toggleVoiceInput() {
    const Recognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!Recognition) {
      showToast('Voice input is not supported in this browser.');
      return;
    }

    if (speechRecognition) {
      speechRecognition.stop();
      speechRecognition = null;
      return;
    }

    speechRecognition = new Recognition();
    speechRecognition.lang = navigator.language || 'en-IN';
    speechRecognition.interimResults = true;

    speechRecognition.onresult = event => {
      let text = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        text += event.results[i][0].transcript;
      }

      els.messageInput.value = text;
      autoResize();
    };

    speechRecognition.onend = () => {
      speechRecognition = null;
    };

    speechRecognition.start();
  }

  function wireEvents() {
    els.newChatBtn.onclick = () => startNewChat();
    els.newChatTopBtn.onclick = () => startNewChat();

    els.sendBtn.onclick = sendMessage;

    els.messageInput.oninput = autoResize;

    els.messageInput.onkeydown = event => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
      }
    };

    els.openSidebar.onclick = showSidebar;
    els.closeSidebar.onclick = closeSidebar;
    els.sidebarScrim.onclick = closeSidebar;

    els.clearHistoryBtn.onclick = () => {
      if (!confirm('Clear all saved conversations?')) return;

      conversations = [];
      currentId = null;
      saveConversations();
      startNewChat(false);
    };

    els.allChatsBtn.onclick = () => {
      els.allChatsBtn.classList.add('active');
      els.savedChatsBtn.classList.remove('active');
      renderConversationList();
    };

    els.savedChatsBtn.onclick = () => {
      els.savedChatsBtn.classList.add('active');
      els.allChatsBtn.classList.remove('active');
      renderConversationList();
    };

    els.themeBtn.onclick = () => {
      applyTheme(
        document.body.classList.contains('light-theme')
          ? 'dark'
          : 'light'
      );
    };

    els.helpBtn.onclick = () => els.helpDialog.showModal();
    els.closeHelp.onclick = () => els.helpDialog.close();

    els.attachBtn.onclick = () => els.fileInput.click();

    els.fileInput.onchange = event => {
      readFiles(event.target.files);
      event.target.value = '';
    };

    els.micBtn.onclick = toggleVoiceInput;

    document.querySelectorAll('.suggestion-card').forEach(card => {
      card.onclick = () => {
        els.messageInput.value = card.dataset.prompt;
        autoResize();
        els.messageInput.focus();
      };
    });

    [els.webSearchBtn, els.deepResearchBtn, els.imageGenBtn]
      .forEach(button => {
        button.onclick = () => {
          showToast('This tool is not connected yet.');
        };
      });

    els.loginForm.onsubmit = event => {
      event.preventDefault();
      showToast('Workspace login is not configured.');
    };

    els.logoutBtn.onclick = () => showLogin();

    document.addEventListener('keydown', event => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        startNewChat();
      }

      if (event.key === 'Escape') closeSidebar();
    });
  }

  init();
})();
