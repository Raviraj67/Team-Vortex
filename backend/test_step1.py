import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.engines import config

print("Gemini key loaded:", bool(config.GEMINI_API_KEY))
print("Groq key loaded:  ", bool(config.GROQ_API_KEY))

from google import genai
client = genai.Client(api_key=config.GEMINI_API_KEY)
r = client.models.generate_content(model=config.PRIMARY_MODEL, contents="Reply with the single word: ready")
print("Gemini says:", r.text)

from groq import Groq
g = Groq(api_key=config.GROQ_API_KEY)
c = g.chat.completions.create(model=config.FALLBACK_MODEL, messages=[{"role": "user", "content": "Reply with the single word: ready"}])
print("Groq says:  ", c.choices[0].message.content)