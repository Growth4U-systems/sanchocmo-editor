import "dotenv/config";

async function main() {
  const key = process.env.MINIMAX_API_KEY?.trim();
  if (!key) {
    console.error("NO MINIMAX_API_KEY");
    process.exit(1);
  }

  const bases = [
    "https://api.minimax.io",
    "https://api.minimaxi.com",
    "https://api.minimax.chat",
  ];

  const body = {
    model: "MiniMax-Hailuo-2.3",
    prompt: "A calm blue sky with soft clouds",
    duration: 6,
    resolution: "768P",
  };

  for (const base of bases) {
    try {
      const res = await fetch(`${base}/v1/video_generation`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      console.log("\n---", base, "HTTP", res.status);
      console.log(JSON.stringify(data, null, 2));
    } catch (e) {
      console.log("\n---", base, "ERROR", e instanceof Error ? e.message : e);
    }
  }

  // Token plan remains
  try {
    const res = await fetch("https://www.minimax.io/v1/token_plan/remains", {
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    });
    console.log("\n--- token_plan/remains HTTP", res.status);
    console.log(JSON.stringify(await res.json(), null, 2).slice(0, 2000));
  } catch (e) {
    console.log("token_plan error", e);
  }
}

main();
