
(() => {
  const $ = selector => document.querySelector(selector);

  const els = {
    loginScreen: $("#loginScreen"),
    loginForm: $("#loginForm"),
    passwordInput: $("#passwordInput"),
    loginError: $("#loginError"),
    sidebar: $("#sidebar"),
    sidebarScrim: $("#sidebarScrim"),
    openSidebar: $("#openSidebar"),
    closeSidebar: $("#closeSidebar"),
    appShell: $("#appShell"),
    newChatBtn: $("#newChatBtn"),
    newChatTopBtn: $("#newChatTopBtn"),
    conversationList: $("#conversationList"),
    clearHistoryBtn: $("#clearHistoryBtn"),
    allChatsBtn: $("#allChatsBtn"),
    savedChatsBtn: $("#savedChatsBtn"),
    themeBtn: $("#themeBtn"),
    helpBtn: $("#helpBtn"),
    helpDialog: $("#helpDialog"),
    closeHelp: $("#closeHelp"),
    logoutBtn: $("#logoutBtn"),
    connectionStatus: $("#connectionStatus"),
    welcomeView: $("#welcomeView"),
    messages: $("#messages"),
    chatArea: $("#chatArea"),
    topbarTitle: $("#topbarTitle"),
    messageInput: $("#messageInput"),
    sendBtn: $("#sendBtn"),
    attachBtn: $("#attachBtn"),
    fileInput: $("#fileInput"),
    attachmentPreview: $("#attachmentPreview"),
    webSearchBtn: $("#webSearchBtn"),
    deepResearchBtn: $("#deepResearchBtn"),
    imageGenBtn: $("#imageGenBtn"),
    micBtn: $("#micBtn"),
    modelSelect: $("#modelSelect"),
    toast: $("#toast")
  };

  const WORKER_URL =
    "https://nova-ai-brain.zaiduu1911.workers.dev/api/chat";

  const STORAGE_KEY = "nova_conversations_v1";
  const THEME_KEY = "nova_theme_v1";

  let conversations = loadConversations();
  let currentId = null;
  let pendingFiles = [];
  let sending = false;
  let speechRecognition = null;
  let toastTimer = null;

  const micIcon = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="12"
        rx="3" fill="none" stroke="currentColor"
        stroke-width="1.8"/>
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0
        M12 18v3.5 M8.5 21.5h7"
        fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;

  function uid() {
    return Date.now().toString(36) +
      Math.random().toString(36).slice(2, 8);
  }

  function loadConversations() {
    try {
      const data = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "[]"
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
      showToast("Browser storage is full.");
    }
  }

  function activeConversation() {
    return conversations.find(c => c.id === currentId);
  }

  function showToast(message) {
    if (!els.toast) return;

    els.toast.textContent = message;
    els.toast.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => els.toast.classList.remove("show"),
      2600
    );
  }

  function init() {
    if (!els.appShell || !els.messages || !els.messageInput) {
      console.error("NOVA: Required HTML elements are missing.");
      return;
    }

    els.loginScreen?.classList.add("hidden");
    els.appShell.classList.remove("hidden");

    applyTheme(
      localStorage.getItem(THEME_KEY) || "dark"
    );

    if (els.connectionStatus) {
      els.connectionStatus.textContent = "Cloudflare AI · Connected";
    }

    if (els.micBtn) {
      els.micBtn.innerHTML = micIcon;
      els.micBtn.setAttribute("aria-label", "Voice input");
    }

    renderConversationList();
    wireEvents();

    if (conversations.length) {
      openConversation(conversations[0].id);
    } else {
      startNewChat(false);
    }
  }

  function startNewChat(focus = true) {
    currentId = uid();

    conversations.unshift({
      id: currentId,
      title: "New chat",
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
    if (!els.conversationList) return;

    const filtered = els.savedChatsBtn?.classList.contains("active")
      ? conversations.filter(c => c.starred)
      : conversations;

    els.conversationList.innerHTML = "";

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "empty-history";
      empty.textContent = "No conversations yet.";
      els.conversationList.append(empty);
      return;
    }

    filtered.slice(0, 40).forEach(c => {
      const row = document.createElement("div");
      row.className =
        "conversation-item" +
        (c.id === currentId ? " selected" : "");

      const name = document.createElement("span");
      name.className = "conversation-name";
      name.textContent = c.title;

      const star = document.createElement("button");
      star.className = "star-toggle";
      star.textContent = c.starred ? "★" : "☆";
      star.setAttribute("aria-label", "Star conversation");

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

    els.welcomeView.classList.toggle("hidden", hasMessages);
    els.messages.classList.toggle("hidden", !hasMessages);
    els.messages.innerHTML = "";

    c.messages.forEach(message => {
      appendMessage(message, false);
    });

    scrollToBottom();
  }

  function renderMarkdown(element, raw) {
    if (window.marked && window.DOMPurify) {
      const html = window.marked.parse(raw, {
        breaks: true,
        gfm: true
      });

      element.innerHTML = window.DOMPurify.sanitize(html);
    } else {
      element.textContent = raw;
    }
  }

  function appendMessage(message, scroll = true) {
    const wrapper = document.createElement("article");
    wrapper.className = `message ${message.role}`;

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent =
      message.role === "assistant" ? "N" : "Y";

    const body = document.createElement("div");
    body.className = "message-body";

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const who = document.createElement("strong");
    who.textContent =
      message.role === "assistant" ? "NOVA" : "You";

    const time = document.createElement("span");
    time.textContent = message.time || "";

    meta.append(who, time);

    const content = document.createElement("div");
    content.className = "message-content";

    if (message.role === "assistant") {
      renderMarkdown(content, message.text || "");
    } else {
      content.textContent = message.text || "(File attached)";
    }

    body.append(meta, content);

    if (message.role === "assistant") {
      const actions = document.createElement("div");
      actions.className = "message-actions";

      const copy = document.createElement("button");
      copy.textContent = "Copy";
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(message.text || "");
          showToast("Copied!");
        } catch {
          showToast("Could not copy text.");
        }
      };

      const speak = document.createElement("button");
      speak.textContent = "Read aloud";
      speak.onclick = () => speakText(message.text || "");

      actions.append(copy, speak);
      body.append(actions);
    }

    wrapper.append(avatar, body);
    els.messages.append(wrapper);

    if (scroll) scrollToBottom();

    return { wrapper, content };
  }

  function addTyping() {
    removeTyping();

    const div = document.createElement("article");
    div.className = "message assistant";
    div.id = "typingMessage";

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "N";

    const body = document.createElement("div");
    body.className = "message-body";

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const name = document.createElement("strong");
    name.textContent = "NOVA";

    const status = document.createElement("span");
    status.textContent = "Thinking…";
    status.id = "thinkingStatus";

    const dots = document.createElement("div");
    dots.className = "typing-dots";
    dots.innerHTML = "<i></i><i></i><i></i>";

    meta.append(name, status);
    body.append(meta, dots);
    div.append(avatar, body);

    els.messages.append(div);
    scrollToBottom();
  }

  function removeTyping() {
    $("#typingMessage")?.remove();
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      els.chatArea.scrollTop = els.chatArea.scrollHeight;
    });
  }

  function titleFrom(text) {
    const clean = (text || "New chat")
      .replace(/\s+/g, " ")
      .trim();

    return clean.length > 34
      ? clean.slice(0, 34) + "…"
      : clean;
  }

  function timeNow() {
    return new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  async function streamReply(conversation) {
    const history = conversation.messages
      .filter(m =>
        ["user", "assistant"].includes(m.role) &&
        typeof m.text === "string"
      )
      .slice(-16)
      .map(m => ({
        role: m.role,
        content: m.text
      }));

    const response = await fetch(WORKER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: history
      })
    });

    if (!response.ok) {
      let message = "AI request failed.";

      try {
        const data = await response.json();
        message = data.error || data.message || message;
      } catch {}

      throw new Error(message);
    }

    if (!response.body) {
      throw new Error("Your browser does not support streamed replies.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let fullText = "";
    let messageElements = null;

    while (true) {
      const { value, done } = await reader.read();

      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      if (!chunk) continue;

      if (!messageElements) {
        removeTyping();

        const assistantMessage = {
          role: "assistant",
          text: "",
          time: timeNow()
        };

        conversation.messages.push(assistantMessage);
        messageElements = appendMessage(assistantMessage, false);
        messageElements.content.classList.add("streaming");
      }

      fullText += chunk;

      // Show each incoming piece immediately.
      messageElements.content.textContent = fullText;
      scrollToBottom();
    }

    fullText += decoder.decode();

    if (!messageElements) {
      throw new Error("The AI returned an empty reply. Please try again.");
    }

    if (!fullText.trim()) {
      throw new Error("The AI returned an empty reply. Please try again.");
    }

    const assistantMessage =
      conversation.messages[conversation.messages.length - 1];

    assistantMessage.text = fullText;

    messageElements.content.classList.remove("streaming");
    renderMarkdown(messageElements.content, fullText);

    saveConversations();
    renderConversationList();
  }

  async function sendMessage() {
    if (sending) return;

    const text = els.messageInput.value.trim();

    if (!text && !pendingFiles.length) return;

    if (pendingFiles.length) {
      showToast("File analysis is not connected yet. Remove attachments to chat.");
      return;
    }

    let conversation = activeConversation();

    if (!conversation) {
      startNewChat(false);
      conversation = activeConversation();
    }

    sending = true;
    els.sendBtn.disabled = true;

    const userMessage = {
      role: "user",
      text,
      time: timeNow()
    };

    conversation.messages.push(userMessage);

    if (conversation.title === "New chat") {
      conversation.title = titleFrom(text);
    }

    els.messageInput.value = "";
    autoResize();

    els.welcomeView.classList.add("hidden");
    els.messages.classList.remove("hidden");

    appendMessage(userMessage);
    renderConversationList();
    saveConversations();
    addTyping();

    try {
      await streamReply(conversation);
    } catch (error) {
      removeTyping();

      const errorMessage = {
        role: "assistant",
        text: "NOVA error: " + (error.message || "Something went wrong."),
        time: timeNow()
      };

      conversation.messages.push(errorMessage);
      appendMessage(errorMessage);
      saveConversations();
    } finally {
      removeTyping();
      sending = false;
      els.sendBtn.disabled = false;
      els.messageInput.focus();
    }
  }

  function autoResize() {
    els.messageInput.style.height = "auto";
    els.messageInput.style.height =
      Math.min(els.messageInput.scrollHeight, 180) + "px";
  }

  function applyTheme(theme) {
    document.body.classList.toggle(
      "light-theme",
      theme === "light"
    );

    const tail = els.themeBtn?.querySelector(".nav-tail");
    if (tail) tail.textContent = theme === "light" ? "Light" : "Dark";

    localStorage.setItem(THEME_KEY, theme);
  }

  function closeSidebar() {
    els.sidebar?.classList.remove("open");
    els.sidebarScrim?.classList.remove("show");
  }

  function showSidebar() {
    els.sidebar?.classList.add("open");
    els.sidebarScrim?.classList.add("show");
  }

  function speakText(text) {
    if (!("speechSynthesis" in window)) {
      showToast("Read aloud is not supported.");
      return;
    }

    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(
      text.slice(0, 12000)
    );

    speechSynthesis.speak(utterance);
  }

  function renderAttachmentPreview() {
    els.attachmentPreview.innerHTML = "";
    els.attachmentPreview.classList.add("hidden");
    pendingFiles = [];
  }

  function readFiles(files) {
    pendingFiles = Array.from(files || []).slice(0, 4);

    if (files.length > 4) {
      showToast("Maximum 4 files allowed.");
    }

    els.attachmentPreview.innerHTML = "";

    pendingFiles.forEach((file, index) => {
      const chip = document.createElement("div");
      chip.className = "attachment-chip";
      chip.textContent = file.name;

      const remove = document.createElement("button");
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Remove attachment");

      remove.onclick = () => {
        pendingFiles.splice(index, 1);
        renderAttachmentPreview();
        if (pendingFiles.length) {
          readFiles(pendingFiles);
        }
      };

      chip.append(remove);
      els.attachmentPreview.append(chip);
    });

    els.attachmentPreview.classList.toggle(
      "hidden",
      pendingFiles.length === 0
    );
  }

  function toggleVoiceInput() {
    const Recognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!Recognition) {
      showToast("Voice input is not supported in this browser.");
      return;
    }

    if (speechRecognition) {
      speechRecognition.stop();
      return;
    }

    const recognition = new Recognition();
    speechRecognition = recognition;

    recognition.lang = navigator.language || "en-IN";
    recognition.interimResults = true;
    recognition.continuous = false;

    els.micBtn.classList.add("listening");
    els.micBtn.setAttribute("aria-label", "Stop voice input");

    recognition.onresult = event => {
      let text = "";

      for (let i = 0; i < event.results.length; i++) {
        text += event.results[i][0].transcript;
      }

      els.messageInput.value = text;
      autoResize();
    };

    recognition.onerror = event => {
      if (event.error !== "no-speech") {
        showToast("Microphone error: " + event.error);
      }
    };

    recognition.onend = () => {
      if (speechRecognition === recognition) {
        speechRecognition = null;
      }

      els.micBtn.classList.remove("listening");
      els.micBtn.setAttribute("aria-label", "Voice input");
    };

    try {
      recognition.start();
    } catch {
      speechRecognition = null;
      els.micBtn.classList.remove("listening");
      showToast("Could not start microphone.");
    }
  }

  function showLogin() {
    // Workspace login is not configured in this version.
    showToast("Workspace locking is not configured.");
  }

  function wireEvents() {
    els.newChatBtn.onclick = () => startNewChat();
    els.newChatTopBtn.onclick = () => startNewChat();
    els.sendBtn.onclick = sendMessage;

    els.messageInput.oninput = autoResize;

    els.messageInput.onkeydown = event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
      }
    };

    els.openSidebar.onclick = showSidebar;
    els.closeSidebar.onclick = closeSidebar;
    els.sidebarScrim.onclick = closeSidebar;

    els.clearHistoryBtn.onclick = () => {
      if (!confirm("Clear all saved conversations?")) return;

      conversations = [];
      currentId = null;
      saveConversations();
      startNewChat(false);
    };

    els.allChatsBtn.onclick = () => {
      els.allChatsBtn.classList.add("active");
      els.savedChatsBtn.classList.remove("active");
      renderConversationList();
    };

    els.savedChatsBtn.onclick = () => {
      els.savedChatsBtn.classList.add("active");
      els.allChatsBtn.classList.remove("active");
      renderConversationList();
    };

    els.themeBtn.onclick = () => {
      applyTheme(
        document.body.classList.contains("light-theme")
          ? "dark"
          : "light"
      );
    };

    els.helpBtn.onclick = () => els.helpDialog.showModal();
    els.closeHelp.onclick = () => els.helpDialog.close();

    els.attachBtn.onclick = () => els.fileInput.click();

    els.fileInput.onchange = event => {
      readFiles(event.target.files);
      event.target.value = "";
    };

    els.micBtn.onclick = toggleVoiceInput;

    document.querySelectorAll(".suggestion-card").forEach(card => {
      card.onclick = () => {
        els.messageInput.value = card.dataset.prompt || "";
        autoResize();
        els.messageInput.focus();
      };
    });

    [els.webSearchBtn, els.deepResearchBtn, els.imageGenBtn]
      .forEach(button => {
        button.onclick = () => {
          showToast("This feature is not connected yet.");
        };
      });

    if (els.loginForm) {
      els.loginForm.onsubmit = event => {
        event.preventDefault();
        showToast("Workspace login is not configured.");
      };
    }

    els.logoutBtn.onclick = showLogin;

    document.addEventListener("keydown", event => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        startNewChat();
      }

      if (event.key === "Escape") closeSidebar();
    });
  }

  init();
})();
