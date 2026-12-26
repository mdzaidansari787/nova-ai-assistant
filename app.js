(() => {
  "use strict";

  /* OMNIX CONFIGURATION */

  const WORKER_URL =
    "https://nova-ai-brain.zaiduu1911.workers.dev/api/chat";

  const STORAGE_KEY = "omnix_conversations_v1";
  const THEME_KEY = "omnix_theme_v1";

  const $ = (id) => document.getElementById(id);

  /* DOM ELEMENTS */

  const sidebar = $("sidebar");
  const overlay = $("overlay");

  const menuBtn = $("menuBtn");
  const closeSidebar = $("closeSidebar");

  const newChatBtn = $("newChatBtn");
  const topNewChat = $("topNewChat");

  const historyList = $("historyList");
  const clearHistory = $("clearHistory");

  const welcome = $("welcome");
  const messagesEl = $("messages");
  const chatArea = $("chatArea");

  const chatForm = $("chatForm");
  const messageInput = $("messageInput");

  const sendBtn = $("sendBtn");
  const micBtn = $("micBtn");
  const themeToggle = $("themeToggle");

  /* APPLICATION STATE */

  let conversations = loadConversations();
  let activeChatId = null;
  let isGenerating = false;

  let recognition = null;
  let isListening = false;

  /* LOCAL STORAGE */

  function loadConversations() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "[]"
      );

      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function saveConversations() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(conversations)
      );
    } catch (error) {
      console.warn("History save failed:", error);
    }
  }

  function getActiveChat() {
    return conversations.find(
      (chat) => chat.id === activeChatId
    );
  }

  function createChat() {
    const chat = {
      id: Date.now().toString(36) +
        Math.random().toString(36).slice(2, 9),

      title: "New conversation",
      createdAt: Date.now(),
      messages: []
    };

    conversations.unshift(chat);
    activeChatId = chat.id;

    return chat;
  }

  /* SVG ICONS */

  function createIcon(symbolId) {
    const ns = "http://www.w3.org/2000/svg";

    const svg = document.createElementNS(ns, "svg");
    const use = document.createElementNS(ns, "use");

    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#" + symbolId);

    svg.appendChild(use);

    return svg;
  }

  /* SIDEBAR */

  function openSidebar() {
    sidebar.classList.add("open");
    overlay.classList.add("visible");
  }

  function closeSidebarMenu() {
    sidebar.classList.remove("open");
    overlay.classList.remove("visible");
  }

  menuBtn.addEventListener("click", openSidebar);

  closeSidebar.addEventListener(
    "click",
    closeSidebarMenu
  );

  overlay.addEventListener(
    "click",
    closeSidebarMenu
  );

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSidebarMenu();
    }
  });

  /* CHAT HISTORY */

  function renderHistory() {
    historyList.replaceChildren();

    if (!conversations.length) {
      const empty = document.createElement("p");

      empty.textContent = "No conversations yet.";
      empty.style.color = "var(--muted)";
      empty.style.fontSize = "13px";

      historyList.appendChild(empty);
      return;
    }

    conversations.forEach((chat) => {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "history-item";

      if (chat.id === activeChatId) {
        button.classList.add("active");
      }

      button.disabled = isGenerating;

      const label = document.createElement("span");
      label.textContent = chat.title;

      button.appendChild(createIcon("icon-chat"));
      button.appendChild(label);

      button.addEventListener("click", () => {
        if (isGenerating) return;

        stopVoice();

        activeChatId = chat.id;
        messageInput.value = "";

        resizeInput();
        renderChat();
        renderHistory();
        closeSidebarMenu();
      });

      historyList.appendChild(button);
    });
  }

  /* NEW CHAT */

  function startNewChat() {
    if (isGenerating) return;

    stopVoice();

    activeChatId = null;
    messageInput.value = "";

    resizeInput();
    renderChat();
    renderHistory();
    closeSidebarMenu();
  }

  newChatBtn.addEventListener("click", startNewChat);
  topNewChat.addEventListener("click", startNewChat);

  /* CLEAR HISTORY */

  clearHistory.addEventListener("click", () => {
    if (isGenerating) return;

    const confirmed = confirm(
      "Delete all OMNIX conversations from this device?"
    );

    if (!confirmed) return;

    stopVoice();

    conversations = [];
    activeChatId = null;
    messageInput.value = "";

    saveConversations();
    resizeInput();
    renderChat();
    renderHistory();
    closeSidebarMenu();
  });

  /* MESSAGE RENDERING */

  function scrollToBottom() {
    chatArea.scrollTop = chatArea.scrollHeight;
  }

  function createMessageElement(role, content) {
    const wrapper = document.createElement("div");

    wrapper.className = "message " + role;

    if (role === "assistant") {
      const label = document.createElement("div");
      label.className = "assistant-label";

      const name = document.createElement("span");
      name.textContent = "OMNIX";

      label.appendChild(createIcon("omnix-logo"));
      label.appendChild(name);

      wrapper.appendChild(label);
    }

    const body = document.createElement("div");

    body.className = "message-body";
    body.textContent = content;

    wrapper.appendChild(body);

    return wrapper;
  }

  function renderChat() {
    const chat = getActiveChat();

    messagesEl.replaceChildren();

    if (!chat || !chat.messages.length) {
      welcome.hidden = false;
      messagesEl.hidden = true;
      return;
    }

    welcome.hidden = true;
    messagesEl.hidden = false;

    chat.messages.forEach((message) => {
      messagesEl.appendChild(
        createMessageElement(
          message.role,
          message.content
        )
      );
    });

    scrollToBottom();
  }

  /* INPUT AUTO RESIZE */

  function resizeInput() {
    messageInput.style.height = "auto";

    messageInput.style.height =
      Math.min(messageInput.scrollHeight, 180) + "px";
  }

  messageInput.addEventListener("input", resizeInput);

  messageInput.addEventListener("keydown", (event) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.isComposing
    ) {
      event.preventDefault();

      if (!isGenerating) {
        chatForm.requestSubmit();
      }
    }
  });

  /* GENERATING STATE */

  function setGenerating(value) {
    isGenerating = value;

    sendBtn.disabled = value;
    newChatBtn.disabled = value;
    topNewChat.disabled = value;
    clearHistory.disabled = value;
    micBtn.disabled = value;

    renderHistory();
  }

  /* CLOUDFLARE STREAMING */

  async function requestAI(chat, onChunk) {
    const lastMessage =
      chat.messages[chat.messages.length - 1];

    const history = chat.messages
      .slice(0, -1)
      .slice(-10)
      .map((message) => ({
        role: message.role,
        content: message.content
      }));

    const response = await fetch(WORKER_URL, {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        message: lastMessage.content,
        history: history
      })
    });

    if (!response.ok) {
      let errorMessage = "HTTP " + response.status;

      try {
        const data = await response.json();

        if (data.error) {
          errorMessage = String(data.error);
        }
      } catch {
        // Keep the HTTP error message.
      }

      throw new Error(errorMessage);
    }

    const contentType =
      response.headers.get("content-type") || "";

    /* JSON RESPONSE FALLBACK */

    if (contentType.includes("application/json")) {
      const data = await response.json();

      if (data.error) {
        throw new Error(String(data.error));
      }

      const answer =
        data.response ??
        data.reply ??
        data.answer ??
        data.result?.response;

      if (typeof answer !== "string") {
        throw new Error("Unexpected response format.");
      }

      onChunk(answer);
      return answer;
    }

    /* PLAIN TEXT FALLBACK */

    if (!contentType.includes("text/event-stream")) {
      const answer = await response.text();

      onChunk(answer);
      return answer;
    }

    /* LIVE STREAM */

    if (!response.body) {
      throw new Error("Streaming is unavailable.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";
    let answer = "";
    let finished = false;

    function processLine(line) {
      const trimmed = line.trim();

      if (!trimmed.startsWith("data:")) return;

      const raw = trimmed.slice(5).trim();

      if (!raw) return;

      if (raw === "[DONE]") {
        finished = true;
        return;
      }

      let chunk;

      try {
        chunk = JSON.parse(raw);
      } catch {
        return;
      }

      if (chunk.error) {
        throw new Error(
          typeof chunk.error === "string"
            ? chunk.error
            : "AI generation failed."
        );
      }

      const text =
        chunk.response ??
        chunk.choices?.[0]?.delta?.content ??
        "";

      if (typeof text === "string" && text) {
        answer += text;
        onChunk(answer);
      }
    }

    try {
      while (!finished) {
        const { done, value } = await reader.read();

        if (done) {
          buffer += decoder.decode();
          break;
        }

        buffer += decoder.decode(value, {
          stream: true
        });

        const lines = buffer.split("\n");

        buffer = lines.pop() || "";

        for (const line of lines) {
          processLine(line);

          if (finished) break;
        }
      }

      if (!finished && buffer.trim()) {
        processLine(buffer);
      }

      if (finished) {
        await reader.cancel();
      }
    } finally {
      reader.releaseLock();
    }

    if (!answer.trim()) {
      throw new Error("OMNIX returned an empty response.");
    }

    return answer;
  }

  /* SEND MESSAGE */

  async function sendMessage(text) {
    const content = text.trim();

    if (!content || isGenerating) return;

    stopVoice();

    let chat = getActiveChat();

    if (!chat) {
      chat = createChat();
    }

    if (!chat.messages.length) {
      chat.title = content.length > 38
        ? content.slice(0, 38) + "..."
        : content;
    }

    chat.messages.push({
      role: "user",
      content: content
    });

    messageInput.value = "";

    resizeInput();
    saveConversations();
    renderChat();
    setGenerating(true);

    const assistantElement = createMessageElement(
      "assistant",
      "Thinking..."
    );

    assistantElement.classList.add("thinking");

    messagesEl.appendChild(assistantElement);

    const body = assistantElement.querySelector(
      ".message-body"
    );

    scrollToBottom();

    try {
      const answer = await requestAI(
        chat,
        (partialAnswer) => {
          assistantElement.classList.remove("thinking");

          body.textContent = partialAnswer;

          scrollToBottom();
        }
      );

      chat.messages.push({
        role: "assistant",
        content: answer
      });

      saveConversations();

    } catch (error) {
      console.error("OMNIX error:", error);

      assistantElement.classList.remove("thinking");

      body.textContent =
        "Connection error: " + error.message;

    } finally {
      setGenerating(false);
      scrollToBottom();
    }
  }

  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage(messageInput.value);
  });

  /* SUGGESTION CARDS */

  document.querySelectorAll(".suggestion")
    .forEach((button) => {
      button.addEventListener("click", () => {
        if (isGenerating) return;

        messageInput.value =
          button.dataset.prompt || "";

        resizeInput();
        messageInput.focus();
      });
    });

  /* VOICE INPUT */

  function stopVoice() {
    if (recognition && isListening) {
      recognition.stop();
    }
  }

  function setupVoice() {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      micBtn.addEventListener("click", () => {
        alert(
          "Voice input is not supported in this browser. Try Chrome."
        );
      });

      return;
    }

    recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      isListening = true;

      micBtn.classList.add("listening");

      micBtn.setAttribute(
        "aria-label",
        "Stop voice input"
      );
    };

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .filter((result) => result.isFinal)
        .map((result) => result[0].transcript)
        .join(" ");

      if (transcript) {
        messageInput.value = (
          messageInput.value + " " + transcript
        ).trim();

        resizeInput();
      }
    };

    recognition.onend = () => {
      isListening = false;

      micBtn.classList.remove("listening");

      micBtn.setAttribute(
        "aria-label",
        "Voice input"
      );
    };

    recognition.onerror = (event) => {
      isListening = false;
      micBtn.classList.remove("listening");

      console.warn("Voice input:", event.error);

      if (event.error === "not-allowed") {
        alert("Microphone permission is required.");
      }
    };

    micBtn.addEventListener("click", () => {
      if (isGenerating) return;

      if (isListening) {
        recognition.stop();
        return;
      }

      try {
        recognition.start();
      } catch (error) {
        console.warn("Voice input:", error);
      }
    });
  }

  /* PEARL AND DARK THEME */

  function applyTheme(theme) {
    const dark = theme === "dark";

    document.body.classList.toggle(
      "dark-theme",
      dark
    );

    const label = themeToggle.querySelector("span");

    if (label) {
      label.textContent = dark
        ? "Switch to pearl theme"
        : "Switch to dark theme";
    }

    const themeMeta = document.querySelector(
      'meta[name="theme-color"]'
    );

    if (themeMeta) {
      themeMeta.setAttribute(
        "content",
        dark ? "#1E241E" : "#E9E8E3"
      );
    }
  }

  function loadTheme() {
    try {
      return localStorage.getItem(THEME_KEY) || "pearl";
    } catch {
      return "pearl";
    }
  }

  themeToggle.addEventListener("click", () => {
    const nextTheme =
      document.body.classList.contains("dark-theme")
        ? "pearl"
        : "dark";

    applyTheme(nextTheme);

    try {
      localStorage.setItem(THEME_KEY, nextTheme);
    } catch {
      // Theme remains active for this session.
    }
  });

  /* INITIALIZATION */

  function initialize() {
    applyTheme(loadTheme());

    activeChatId = null;

    renderChat();
    renderHistory();

    setupVoice();
    resizeInput();
  }

  initialize();

})();