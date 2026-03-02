import express, { type Express, type Request, type Response } from "express";
import { getOpenAIClient } from "../openai";
import { chatStorage } from "../chat/storage";
import { speechToText, ensureCompatibleFormat } from "./client";

const audioBodyParser = express.json({ limit: "50mb" });

export function registerAudioRoutes(app: Express): void {
  // POST /api/conversations/:id/voice — voice message in, streaming audio+transcript out
  // Separate from /messages (text chat) to avoid route conflicts.
  app.post(
    "/api/conversations/:id/voice",
    audioBodyParser,
    async (req: Request, res: Response) => {
      try {
        const conversationId = parseInt(req.params.id);
        const { audio, voice = "alloy" } = req.body;

        if (!audio) {
          return res.status(400).json({ error: "audio (base64) is required" });
        }

        // 1. Convert any format to OpenAI-compatible WAV/MP3
        const rawBuffer = Buffer.from(audio, "base64");
        const { buffer: audioBuffer, format: inputFormat } =
          await ensureCompatibleFormat(rawBuffer);

        // 2. Transcribe user speech
        const userTranscript = await speechToText(audioBuffer, inputFormat);

        // 3. Persist user turn
        await chatStorage.createMessage(conversationId, "user", userTranscript);

        // 4. Build conversation history
        const history = await chatStorage.getMessagesByConversation(conversationId);
        const chatHistory = history.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        }));

        // 5. Stream audio response
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");

        res.write(
          `data: ${JSON.stringify({ type: "user_transcript", data: userTranscript })}\n\n`,
        );

        const stream = await getOpenAIClient().chat.completions.create({
          model: "gpt-4o-audio-preview",
          modalities: ["text", "audio"],
          audio: { voice, format: "pcm16" },
          messages: chatHistory,
          stream: true,
        } as any);

        let assistantTranscript = "";
        for await (const chunk of stream) {
          const delta = (chunk.choices?.[0]?.delta as any);
          if (!delta) continue;
          if (delta?.audio?.transcript) {
            assistantTranscript += delta.audio.transcript;
            res.write(
              `data: ${JSON.stringify({ type: "transcript", data: delta.audio.transcript })}\n\n`,
            );
          }
          if (delta?.audio?.data) {
            res.write(
              `data: ${JSON.stringify({ type: "audio", data: delta.audio.data })}\n\n`,
            );
          }
        }

        // 6. Persist assistant turn
        await chatStorage.createMessage(
          conversationId,
          "assistant",
          assistantTranscript,
        );

        res.write(
          `data: ${JSON.stringify({ type: "done", transcript: assistantTranscript })}\n\n`,
        );
        res.end();
      } catch (error) {
        console.error("Error in voice message:", error);
        if (res.headersSent) {
          res.write(
            `data: ${JSON.stringify({ type: "error", error: "Voice processing failed" })}\n\n`,
          );
          res.end();
        } else {
          res.status(500).json({ error: "Failed to process voice message" });
        }
      }
    },
  );
}
