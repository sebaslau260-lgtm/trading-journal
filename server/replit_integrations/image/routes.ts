import type { Express, Request, Response } from "express";
import { getOpenAIClient } from "../openai";

export function registerImageRoutes(app: Express): void {
  // POST /api/generate-image — generate an image from a text prompt
  app.post("/api/generate-image", async (req: Request, res: Response) => {
    try {
      const { prompt, size = "1024x1024" } = req.body;

      if (!prompt) {
        return res.status(400).json({ error: "prompt is required" });
      }

      const response = await getOpenAIClient().images.generate({
        model: "dall-e-3",
        prompt,
        n: 1,
        size: size as "1024x1024" | "1792x1024" | "1024x1792",
        response_format: "b64_json",
      });

      const imageData = response.data[0];
      res.json({
        b64_json: imageData.b64_json,
        revised_prompt: imageData.revised_prompt,
      });
    } catch (error) {
      console.error("Error generating image:", error);
      res.status(500).json({ error: "Failed to generate image" });
    }
  });
}
