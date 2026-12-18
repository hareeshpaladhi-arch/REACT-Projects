
import { useEffect, useRef, useState } from "react";

import {
  Bot,
  X,
  Send,
  MessageCircle,
  Minimize2
} from "lucide-react";

import "./GlobalCopilot.css";

const COPILOT_API_URL =
  import.meta.env.VITE_COPILOT_API_URL ||
  "/api/ai/copilot/chat";

export default function GlobalCopilot({ activeMenu, isAdmin }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hello! I'm your WorkSync AI Copilot. I can help with timesheets, leave management, approvals, holidays and your workspace."
    }
  ]);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  /* =====================================================
     EMPLOYEE INFORMATION
  ===================================================== */

  const employee = (() => {
    try {
      return JSON.parse(
        localStorage.getItem("currentEmployee") || "{}"
      );
    } catch (error) {
      console.error("Unable to read employee information:", error);
      return {};
    }
  })();

  /* =====================================================
     AUTO SCROLL AND INPUT FOCUS
  ===================================================== */

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth"
      });

      inputRef.current?.focus();
    }
  }, [messages, isOpen, isMinimized]);

  /* =====================================================
     SEND MESSAGE TO AI
  ===================================================== */

  const sendMessage = async (event) => {
    event?.preventDefault();

    const question = input.trim();

    if (!question || isLoading) {
      return;
    }

    const userMessage = {
      role: "user",
      content: question
    };

    const updatedMessages = [
      ...messages,
      userMessage
    ];

    setMessages(updatedMessages);
    setInput("");
    setIsLoading(true);

    try {
      const token = localStorage.getItem("authToken");

      const response = await fetch(COPILOT_API_URL, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",

          ...(token
            ? {
                Authorization: `Bearer ${token}`
              }
            : {})
        },

        credentials: "include",

        body: JSON.stringify({
          message: question,

          history: updatedMessages,

          context: {
            application: "WorkSync",

            currentSection: activeMenu,

            employeeName:
              employee.employeeName ||
              employee.name ||
              employee.employee_name ||
              "",

            employeeId:
              employee.employeeId ||
              employee.employee_id ||
              employee.id ||
              "",

            role: employee.role || "",

            isAdmin: Boolean(isAdmin)
          }
        })
      });

      if (response.status === 401) {
        window.dispatchEvent(
          new Event("auth:expired")
        );

        throw new Error(
          "Your session has expired. Please sign in again."
        );
      }

      if (!response.ok) {
        throw new Error(
          `Copilot request failed (${response.status}).`
        );
      }

      const data = await response.json();

      const answer =
        data.answer ||
        data.message ||
        data.response ||
        data.reply;

      if (!answer) {
        throw new Error(
          "The AI service returned an empty response."
        );
      }

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: answer
        }
      ]);

    } catch (error) {
      console.error(
        "WorkSync Copilot error:",
        error
      );

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content:
            error.message ||
            "Unable to connect to the AI assistant. Please try again."
        }
      ]);

    } finally {
      setIsLoading(false);
    }
  };

  /* =====================================================
     SUGGESTIONS
  ===================================================== */

  const handleSuggestion = (suggestion) => {
    setInput(suggestion);
    inputRef.current?.focus();
  };

  const suggestions = [
    "How do I apply for leave?",
    "Explain my timesheet",
    "How do approvals work?"
  ];

  /* =====================================================
     WORKSYNC SVG ICON
  ===================================================== */

  const WorkSyncIcon = () => (
    <svg
      className="worksync-copilot-icon"
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="ws-bg"
          x1="5"
          y1="4"
          x2="59"
          y2="62"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#A855F7" />
          <stop offset=".55" stopColor="#5145CD" />
          <stop offset="1" stopColor="#087CF0" />
        </linearGradient>

        <linearGradient
          id="ws-metal"
          x1="13"
          y1="19"
          x2="51"
          y2="47"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFFFFF" />
          <stop offset=".5" stopColor="#C9E9FF" />
          <stop offset="1" stopColor="#FFFFFF" />
        </linearGradient>

        <linearGradient
          id="ws-arrow"
          x1="15"
          y1="10"
          x2="53"
          y2="48"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#8BFFFF" />
          <stop offset="1" stopColor="#35A9FF" />
        </linearGradient>

        <filter
          id="ws-shadow"
          x="-20%"
          y="-20%"
          width="140%"
          height="150%"
        >
          <feDropShadow
            dx="0"
            dy="3"
            stdDeviation="2"
            floodColor="#10105C"
            floodOpacity=".5"
          />
        </filter>
      </defs>

      {/* Background */}

      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="19"
        fill="url(#ws-bg)"
      />

      {/* Glass border */}

      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="18"
        stroke="#FFFFFF"
        strokeOpacity=".38"
        strokeWidth="1.5"
      />

      {/* Upper synchronization arrow */}

      <path
        d="M12 20 Q32 5 51 20"
        stroke="url(#ws-arrow)"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />

      <path
        d="M44 12 L52 20 L42 23"
        fill="url(#ws-arrow)"
      />

      {/* W shadow */}

      <path
        d="M12 25 L20 43 Q21 46 24 42 L31 30 L39 43 Q42 47 44 42 L52 25"
        stroke="#252080"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity=".5"
        transform="translate(0 2)"
        filter="url(#ws-shadow)"
      />

      {/* Main metallic W */}

      <path
        d="M12 24 L20 42 Q21 45 24 41 L31 29 L39 42 Q42 45 44 41 L52 24"
        stroke="url(#ws-metal)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />

      {/* Lower synchronization arrow */}

      <path
        d="M52 43 Q32 60 13 43"
        stroke="#D18AFF"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />

      <path
        d="M20 43 L12 43 L14 51"
        fill="#D18AFF"
      />
    </svg>
  );

  /* =====================================================
     COMPONENT UI
  ===================================================== */

  return (
    <div className="global-copilot">

      {/* FLOATING WORKSYNC ICON BUTTON */}

      {!isOpen && (
        <button
          type="button"
          className="copilot-floating-button"
          onClick={() => {
            setIsOpen(true);
            setIsMinimized(false);
          }}
          aria-label="Open WorkSync AI Copilot"
          title="WorkSync AI Copilot"
        >
          <WorkSyncIcon />
        </button>
      )}

      {/* COPILOT CHAT WINDOW */}

      {isOpen && (
        <section
          className={`copilot-panel${
            isMinimized
              ? " copilot-minimized"
              : ""
          }`}
          aria-label="WorkSync AI Copilot"
        >

          {/* HEADER */}

          <header className="copilot-header">

            <div className="copilot-header-info">

              <div className="copilot-avatar">
                <Bot size={21} />
              </div>

              <div>
                <h3>WorkSync Copilot</h3>

                <span>
                  <i className="copilot-online-dot" />
                  AI Assistant · {activeMenu || "Workspace"}
                </span>
              </div>

            </div>

            <div className="copilot-header-actions">

              <button
                type="button"
                onClick={() =>
                  setIsMinimized(!isMinimized)
                }
                title={
                  isMinimized
                    ? "Expand"
                    : "Minimize"
                }
                aria-label={
                  isMinimized
                    ? "Expand Copilot"
                    : "Minimize Copilot"
                }
              >
                <Minimize2 size={17} />
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close"
                aria-label="Close Copilot"
              >
                <X size={19} />
              </button>

            </div>
          </header>

          {!isMinimized && (
            <>

              {/* CURRENT SECTION */}

              <div className="copilot-context">
                <MessageCircle size={14} />

                <span>
                  Current section: {activeMenu || "Workspace"}
                </span>
              </div>

              {/* CHAT MESSAGES */}

              <div className="copilot-messages">

                {messages.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={`copilot-message-row ${message.role}`}
                  >

                    {message.role === "assistant" && (
                      <div className="copilot-message-avatar">
                        <Bot size={15} />
                      </div>
                    )}

                    <div className="copilot-message">
                      {message.content}
                    </div>

                  </div>
                ))}

                {/* TYPING INDICATOR */}

                {isLoading && (
                  <div className="copilot-message-row assistant">

                    <div className="copilot-message-avatar">
                      <Bot size={15} />
                    </div>

                    <div className="copilot-message copilot-typing">
                      <span />
                      <span />
                      <span />
                    </div>

                  </div>
                )}

                <div ref={messagesEndRef} />

              </div>

              {/* SUGGESTED QUESTIONS */}

              {messages.length === 1 && (
                <div className="copilot-suggestions">

                  <p>Try asking</p>

                  {suggestions.map((suggestion) => (
                    <button
                      type="button"
                      key={suggestion}
                      onClick={() =>
                        handleSuggestion(suggestion)
                      }
                    >
                      <MessageCircle size={13} />
                      {suggestion}
                    </button>
                  ))}

                </div>
              )}

              {/* MESSAGE INPUT */}

              <form
                className="copilot-input-area"
                onSubmit={sendMessage}
              >

                <input
                  ref={inputRef}
                  value={input}
                  onChange={(event) =>
                    setInput(event.target.value)
                  }
                  placeholder="Ask anything about WorkSync..."
                  disabled={isLoading}
                  aria-label="Ask WorkSync Copilot"
                />

                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  aria-label="Send message"
                  title="Send message"
                >
                  <Send size={17} />
                </button>

              </form>

              {/* FOOTER */}

              <footer className="copilot-footer">
                AI-generated responses may need verification.
              </footer>

            </>
          )}

        </section>
      )}

    </div>
  );
}
