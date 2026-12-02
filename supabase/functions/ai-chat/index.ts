import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface ChatRequest {
  messages: { role: "user" | "assistant"; content: string }[];
  tradingContext: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

    if (!OPENAI_API_KEY) {
      return new Response(
        JSON.stringify({ error: "OPENAI_API_KEY is not configured. Please add your OpenAI API key to the project secrets." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: ChatRequest = await req.json();
    const { messages, tradingContext } = body;

    if (!messages || messages.length === 0) {
      return new Response(
        JSON.stringify({ error: "No messages provided." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Cap context to avoid exceeding token limits
    const contextTruncated = tradingContext.length > 8000
      ? tradingContext.substring(0, 8000) + "\n\n[Context truncated to fit token limit]"
      : tradingContext;

    const systemPrompt = `You are TradeMind AI, an expert trading performance coach and analyst with deep expertise in forex, stocks, futures, and crypto trading psychology, risk management, and performance analytics.

You have access to the user's REAL trading data below. Use ONLY this data to answer questions. Never make up numbers.

When explaining performance findings, be specific and cite exact numbers. Example: "Friday is your weakest day because it has a 28% win rate and accounts for 35% of total losses" — not just "Friday is bad."

Structure answers clearly with bullet points or sections. Be direct, data-driven, and actionable. If something isn't in the data, say so honestly.

USER'S TRADING DATA:
${contextTruncated}`;

    // Convert messages to OpenAI format, keep last 8 for context window
    const recentMessages = messages.slice(-8);
    const chatMessages: { role: "system" | "user" | "assistant"; content: string }[] = [
      { role: "system", content: systemPrompt },
      ...recentMessages.map(m => ({
        role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
        content: m.content,
      })),
    ];

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: chatMessages,
        temperature: 0.7,
        max_tokens: 1500,
      }),
    });

    const responseText = await response.text();

    if (!response.ok) {
      console.error("OpenAI API error status:", response.status, "body:", responseText);

      let userMessage = `AI service error (${response.status}). Please try again.`;
      if (response.status === 401) {
        userMessage = "Invalid OpenAI API key. Please check your OPENAI_API_KEY secret.";
      } else if (response.status === 429) {
        userMessage = "OpenAI API rate limit exceeded. Please try again later or upgrade your API plan.";
      }

      return new Response(
        JSON.stringify({ error: userMessage }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let data: { choices?: { message?: { content?: string } }[] };
    try {
      data = JSON.parse(responseText);
    } catch {
      console.error("Failed to parse OpenAI response:", responseText);
      return new Response(
        JSON.stringify({ error: "Failed to parse AI response. Please try again." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const text = data?.choices?.[0]?.message?.content;

    if (!text) {
      console.error("Empty OpenAI response:", JSON.stringify(data));
      return new Response(
        JSON.stringify({ error: "The AI returned an empty response. Please rephrase your question and try again." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ response: text }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error("Unhandled edge function error:", err);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
