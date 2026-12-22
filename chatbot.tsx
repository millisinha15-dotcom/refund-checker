import React, { useEffect, useMemo, useState } from "react";
import { Box, Text, render, useApp, useInput } from "ink";
import TextInput from "ink-text-input";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse") as (data: Buffer) => Promise<{ text: string }>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOP_PATH = path.join(__dirname, "Cafe refund SOP.pdf");
const MODEL = "gemini-3.5-flash-lite";
const TEMPERATURE = 0.2;

type Role = "user" | "model";
type ChatMessage = { role: Role; text: string };

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY || process.env.GEMINI_API_KYE;
  if (!key) {
    throw new Error(
      "Missing GEMINI_API_KEY in .env (expected a line like GEMINI_API_KEY=your_key)."
    );
  }
  return key.trim();
}

async function loadSopText(): Promise<string> {
  const data = fs.readFileSync(SOP_PATH);
  const parsed = await pdfParse(data);
  const text = parsed.text.replace(/\s+/g, " ").trim();
  if (!text) {
    throw new Error("Could not read text from Cafe refund SOP.pdf.");
  }
  return text;
}

function buildSystemInstruction(sopText: string): string {
  return [
    "You are the Chai Corner Cafe refund assistant.",
    "Answer ONLY using the Cafe Refund SOP text provided below.",
    "Do not use outside knowledge, assumptions, or made-up policy.",
    "If the answer is not in the SOP, say: \"I can only answer from the Cafe refund SOP.\"",
    "Keep answers short, clear, and factual.",
    "When relevant, base decisions on these SOP rules:",
    "- Refund allowed only within 7 days of purchase.",
    "- Customer must show the bill.",
    "- Opened food or drink gets no refund.",
    "- Refunds above INR 500 need manager approval.",
    "- If rules 1-3 fail: Reject. If 1-3 pass and amount is above INR 500: Ask manager. Otherwise: Approve.",
    "- Refunds are paid back the same way the customer paid (cash or UPI).",
    "",
    "Cafe Refund SOP:",
    sopText,
  ].join("\n");
}

type AppProps = {
  sopText: string;
  apiKey: string;
};

function App({ sopText, apiKey }: AppProps) {
  const { exit } = useApp();
  const ai = useMemo(() => new GoogleGenAI({ apiKey }), [apiKey]);
  const systemInstruction = useMemo(() => buildSystemInstruction(sopText), [sopText]);

  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "model", text: "How can I hep you?" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<"input" | "exit">("input");
  const [error, setError] = useState<string | null>(null);

  useInput((ch, key) => {
    if (key.ctrl && ch === "c") {
      exit();
      return;
    }
    if (key.tab) {
      setFocus((f) => (f === "input" ? "exit" : "input"));
      return;
    }
    if (focus === "exit" && (key.return || ch === " ")) {
      exit();
    }
  });

  async function send(question: string) {
    const trimmed = question.trim();
    if (!trimmed || busy) return;
    if (trimmed.toLowerCase() === "exit" || trimmed.toLowerCase() === "quit") {
      exit();
      return;
    }

    const nextMessages: ChatMessage[] = [...messages, { role: "user", text: trimmed }];
    setMessages(nextMessages);
    setInput("");
    setBusy(true);
    setError(null);

    try {
      const contents = nextMessages.map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const response = await ai.models.generateContent({
        model: MODEL,
        contents,
        config: {
          temperature: TEMPERATURE,
          systemInstruction,
        },
      });

      const answer =
        response.text?.trim() || "I can only answer from the Cafe refund SOP.";
      setMessages((prev) => [...prev, { role: "model", text: answer }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      setMessages((prev) => [
        ...prev,
        { role: "model", text: "Sorry, I could not reach the model. Please try again." },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box marginBottom={1}>
        <Text bold color="cyan">
          Chai Corner Cafe Refund Chatbot
        </Text>
      </Box>

      <Box flexDirection="column" marginBottom={1}>
        {messages.map((m, i) => (
          <Box key={i} marginBottom={0}>
            <Text>
              <Text bold color={m.role === "user" ? "green" : "yellow"}>
                {m.role === "user" ? "You" : "Cafe Bot"}:
              </Text>{" "}
              <Text>{m.text}</Text>
            </Text>
          </Box>
        ))}
        {busy && (
          <Box>
            <Text dimColor>Cafe Bot: thinking...</Text>
          </Box>
        )}
      </Box>

      {error && (
        <Box marginBottom={1}>
          <Text color="red">Error: {error}</Text>
        </Box>
      )}

      <Box>
        <Text bold color={focus === "input" ? "green" : "gray"}>
          {focus === "input" ? "> " : "  "}
          Ask:{" "}
        </Text>
        {focus === "input" ? (
          <TextInput
            value={input}
            onChange={setInput}
            onSubmit={(v) => void send(v)}
            placeholder="Type a question about refunds..."
          />
        ) : (
          <Text dimColor>{input || "Type a question about refunds..."}</Text>
        )}
      </Box>

      <Box marginTop={1}>
        <Text
          inverse={focus === "exit"}
          color={focus === "exit" ? "red" : "gray"}
        >
          {" [ Exit ] "}
        </Text>
        <Text dimColor>  (Tab to switch, Enter to select/exit, Ctrl+C to quit)</Text>
      </Box>

      <Box marginTop={0}>
        <Text dimColor>Answers are based only on Cafe refund SOP.pdf (temp {TEMPERATURE}).</Text>
      </Box>
    </Box>
  );
}

async function main() {
  const apiKey = getApiKey();
  const sopText = await loadSopText();
  render(<App sopText={sopText} apiKey={apiKey} />);
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(msg);
  process.exit(1);
});
