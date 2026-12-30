"use client";

import { useRouter } from "next/navigation";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import ui from "@/app/_ui/ui.module.css";
import {
  BILL_TYPES,
  type BillDraft,
  type ChatAnswer,
  type ChatMessage,
  MAX_BILL_MB,
  MAX_QUESTION,
} from "@/lib/assistant-kinds";
import { formatMoney } from "@/lib/format";
import styles from "./assistant.module.css";
import { readBillFile, send, setDraft } from "./bill-draft";
import { speak, stopSpeaking, useVoice, VOICE_LANGUAGES } from "./use-voice";

const EXAMPLES = [
  "How much are sales this month?",
  "Who do we have to pay?",
  "Who owes us money?",
  "Where is production now?",
  "Open the product page",
];

type Message = ChatMessage & {
  key: number;
  /** A bill that was read, waiting to be checked. */
  draft?: BillDraft;
};

/** What the assistant says about a bill it just read. */
function describeDraft(draft: BillDraft) {
  const changes = draft.changes.map(
    ({ itemName, before, now, percent }) =>
      `${itemName}: ${formatMoney(before)} → ${formatMoney(now)} (${percent > 0 ? "+" : ""}${percent}%)`,
  );
  return [
    `${draft.supplierName || "Supplier"}: ${draft.lines.length} ${draft.lines.length === 1 ? "item" : "items"}.`,
    changes.length > 0
      ? `Price changes:\n${changes.join("\n")}`
      : "No price changes were found.",
    ...(draft.warnings.length > 0
      ? [`To check:\n${draft.warnings.join("\n")}`]
      : []),
    "Nothing is saved yet.",
  ].join("\n\n");
}

/** The helper on every admin page. Its button sits in the sidebar. */
export function Assistant({ hasAi }: { hasAi: boolean }) {
  const router = useRouter();
  // Without a key it answers the usual questions, and can't read bills.
  const title = hasAi ? "AI assistant" : "Assistant";
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"" | "chat" | "bill">("");
  const [aloud, setAloud] = useState(true);
  const [language, setLanguage] = useState<string>(VOICE_LANGUAGES[0].code);
  const nextKey = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const voice = useVoice((heard) => ask(heard[0], heard));

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages, busy, voice.partial, isOpen]);

  const toMessage = (message: Omit<Message, "key">): Message => ({
    ...message,
    key: nextKey.current++,
  });

  async function ask(question: string, heard?: string[]) {
    const asked = question.trim();
    if (!asked || busy) return;
    const chat = [...messages, toMessage({ role: "user", text: asked })];
    setMessages(chat);
    setText("");
    setBusy("chat");
    try {
      const answer: ChatAnswer = await send("/api/assistant", {
        body: JSON.stringify({
          messages: chat.map(({ role, text }) => ({ role, text })),
          heard,
          // "Edit number 5" is about the list on this page.
          path: window.location.pathname,
        }),
      });
      setMessages([...chat, toMessage({ role: "assistant", text: answer.text })]);
      // Only answer aloud when they spoke.
      if (heard && aloud) speak(answer.text);
      if (answer.open) router.push(answer.open);
    } catch (error) {
      toast.error((error as Error).message);
      // So they can send it again.
      setMessages(messages);
      setText(asked);
    } finally {
      setBusy("");
    }
  }

  async function read(bill: File) {
    if (busy) return;
    if (bill.size > MAX_BILL_MB * 1024 * 1024) {
      toast.error(`Choose a file under ${MAX_BILL_MB} MB.`);
      return;
    }
    const chat = [
      ...messages,
      toMessage({ role: "user", text: `Read this bill: ${bill.name}` }),
    ];
    setMessages(chat);
    setBusy("bill");
    try {
      const draft = await readBillFile(bill);
      setMessages([
        ...chat,
        toMessage({ role: "assistant", text: describeDraft(draft), draft }),
      ]);
    } catch (error) {
      toast.error((error as Error).message);
      setMessages(messages);
    } finally {
      setBusy("");
    }
  }

  function close() {
    voice.stop();
    stopSpeaking();
    setIsOpen(false);
  }

  const button = (
    <button
      type="button"
      className={styles.open}
      aria-expanded={isOpen}
      onClick={() => (isOpen ? close() : setIsOpen(true))}
    >
      <Icon path="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
      {hasAi ? "Ask AI" : "Ask"}
    </button>
  );
  if (!isOpen) return button;

  return (
    <>
    {button}
    <section
      className={styles.panel}
      aria-label={title}
      onKeyDown={(event) => event.key === "Escape" && close()}
    >
      <header className={styles.head}>
        <h2 className={ui.cardTitle}>{title}</h2>
        <label className={styles.aloud}>
          <input
            type="checkbox"
            checked={aloud}
            onChange={(event) => {
              setAloud(event.target.checked);
              if (!event.target.checked) stopSpeaking();
            }}
          />
          Speak answers
        </label>
        <button
          type="button"
          className={styles.icon}
          aria-label="Close the assistant"
          onClick={close}
        >
          <Icon path="M6 6l12 12M18 6L6 18" />
        </button>
      </header>

      <div ref={list} className={styles.messages} aria-live="polite">
        {messages.length === 0 && (
          <>
            <p className={ui.note}>
              {hasAi
                ? "Ask about sales, purchases, money or production, say which page or number to open or edit, or attach a supplier's bill to add it as a purchase."
                : "Ask about sales, purchases, money to pay or receive, production, stock or prices. Or say which page, name or number to open or edit."}
            </p>
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                className={styles.example}
                disabled={busy !== ""}
                onClick={() => ask(example)}
              >
                {example}
              </button>
            ))}
          </>
        )}
        {messages.map(({ key, role, text, draft }) => (
          <div
            key={key}
            className={role === "user" ? styles.question : styles.answer}
          >
            {text}
            {draft && (
              <button
                type="button"
                className={`${ui.primary} mt-3 flex!`}
                onClick={() => {
                  setDraft(draft);
                  router.push("/Admin/purchases/new");
                }}
              >
                Check and save
              </button>
            )}
          </div>
        ))}
        {voice.listening && (
          <p className={styles.question}>{voice.partial || "Listening…"}</p>
        )}
        {busy && (
          <p className={ui.note}>
            {busy === "bill" ? "Reading the bill…" : "Looking it up…"}
          </p>
        )}
      </div>

      <form
        className={styles.form}
        onSubmit={(event: SubmitEvent) => {
          event.preventDefault();
          ask(text);
        }}
      >
        <input
          aria-label="Your question"
          placeholder="Ask a question"
          maxLength={MAX_QUESTION}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className={ui.input}
        />
        <div className={styles.controls}>
          <input
            ref={file}
            type="file"
            hidden
            accept={BILL_TYPES.join()}
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              // So the same file can be chosen again.
              event.target.value = "";
              if (chosen) read(chosen);
            }}
          />
          {hasAi && (
          <button
            type="button"
            className={styles.icon}
            aria-label="Attach a supplier's bill"
            title="Attach a supplier's bill (PDF or photo)"
            disabled={busy !== ""}
            onClick={() => file.current?.click()}
          >
            <Icon path="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" />
          </button>
          )}
          <button
            type="button"
            className={`${styles.icon} ${voice.listening ? styles.listening : ""}`}
            aria-label={voice.listening ? "Stop listening" : "Speak"}
            aria-pressed={voice.listening}
            disabled={busy !== ""}
            onClick={() =>
              voice.listening ? voice.stop() : voice.listen(language)
            }
          >
            <Icon path="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
          </button>
          <select
            aria-label="Language you speak"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className={`${ui.input} ${styles.language}`}
          >
            {VOICE_LANGUAGES.map(({ code, label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
          <button className={ui.primary} disabled={busy !== "" || !text.trim()}>
            Send
          </button>
        </div>
      </form>
    </section>
    </>
  );
}

const Icon = ({ path }: { path: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
);
