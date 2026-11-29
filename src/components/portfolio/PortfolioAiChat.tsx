import { useState, type FormEvent } from "react";
import {
  Bot,
  Loader2,
  Send,
  Sparkles,
  User,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";

import type { StoredHolding } from "@/lib/portfolio/data";


type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};


type PortfolioAiChatProps = {
  holdings: StoredHolding[];
};


const API_BASE_URL =
  import.meta.env["VITE_API_BASE_URL"] ||
  "http://127.0.0.1:8000";


const starterQuestions = [
  "Analyze my portfolio",
  "What are my biggest risks?",
  "Which holdings are performing poorly?",
  "How diversified is my portfolio?",
];


export function PortfolioAiChat({
  holdings,
}: PortfolioAiChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);


  async function sendMessage(
    messageText: string,
  ) {
    const trimmedMessage = messageText.trim();

    if (!trimmedMessage || isLoading) {
      return;
    }

    setError(null);
    setInput("");

    const updatedMessages: ChatMessage[] = [
      ...messages,
      {
        role: "user",
        content: trimmedMessage,
      },
    ];

    setMessages(updatedMessages);
    setIsLoading(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error(
          "Your session has expired. Please sign in again.",
        );
      }

      const portfolioHoldings = holdings.map(
        (holding) => ({
          symbol: holding.symbol,
          name: holding.name,
          asset_type: holding.asset_type,
          sector: holding.sector,
          quantity: holding.quantity,
          avg_price: holding.avg_price,
          current_price: holding.current_price,
        }),
      );

      const response = await fetch(
        `${API_BASE_URL}/api/ai/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            message: trimmedMessage,
            holdings: portfolioHoldings,
            history: messages.slice(-12),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail ||
            "The AI assistant could not respond.",
        );
      }

      const assistantMessage: ChatMessage = {
        role: "assistant",
        content: result.answer,
      };

      setMessages((current) => [
        ...current,
        assistantMessage,
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }


  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    void sendMessage(input);
  }


  function handleStarterQuestion(
    question: string,
  ) {
    void sendMessage(question);
  }


  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border p-5">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Sparkles className="size-5" />
          </div>

          <div>
            <h2 className="font-display text-xl">
              Stockwise AI
            </h2>

            <p className="text-sm text-muted-foreground">
              Your personal portfolio analyst
            </p>
          </div>
        </div>

        <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          Gemini
        </span>
      </div>


      {/* Chat messages */}
      <div className="space-y-4 p-5">
        {messages.length === 0 ? (
          <div className="py-5 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-secondary">
              <Bot className="size-7 text-primary" />
            </div>

            <h3 className="mt-4 font-semibold">
              Ask anything about your stocks
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              I can analyze your holdings, explain performance,
              identify risks and answer stock-market questions.
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {starterQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    handleStarterQuestion(question)
                  }
                  className="rounded-full border border-border bg-background px-3 py-2 text-xs transition-colors hover:bg-secondary disabled:opacity-50"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-h-[480px] space-y-4 overflow-y-auto pr-1">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`flex gap-3 ${
                  message.role === "user"
                    ? "justify-end"
                    : "justify-start"
                }`}
              >
                {message.role === "assistant" && (
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Bot className="size-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-foreground"
                  }`}
                >
                  <div className="whitespace-pre-wrap break-words">
                    {message.content}
                  </div>
                </div>

                {message.role === "user" && (
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary">
                    <User className="size-4" />
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center gap-3">
                <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Bot className="size-4" />
                </div>

                <div className="flex items-center gap-2 rounded-2xl bg-secondary px-4 py-3 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Analyzing your question...
                </div>
              </div>
            )}
          </div>
        )}


        {/* Error */}
        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </div>
        )}


        {/* Input */}
        <form
          onSubmit={handleSubmit}
          className="flex items-end gap-2 border-t border-border pt-4"
        >
          <Textarea
            value={input}
            onChange={(event) =>
              setInput(event.target.value)
            }
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey
              ) {
                event.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder="Ask about your portfolio or a stock..."
            className="min-h-[48px] max-h-32 resize-y"
            maxLength={2000}
            disabled={isLoading}
          />

          <Button
            type="submit"
            size="icon"
            className="size-12 shrink-0"
            disabled={
              isLoading || !input.trim()
            }
            aria-label="Send message"
          >
            {isLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
          </Button>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          AI responses may be inaccurate. Verify important
          information before making investment decisions.
        </p>
      </div>
    </section>
  );
}