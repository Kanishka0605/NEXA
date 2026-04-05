export async function synthesizeSpeech(text: string, language: string = "en-IN"): Promise<Blob> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/api/synthesize`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text, language }),
  });

  if (!response.ok) {
    throw new Error("Failed to synthesize speech");
  }

  return await response.blob();
}
