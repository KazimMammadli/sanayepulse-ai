"""Smoke test: API key works and a tool-calling round trip completes. Run: python test_gemini.py"""
import json

from dotenv import load_dotenv
from google import genai

load_dotenv()
client = genai.Client()
MODEL = "gemini-4-hydrogen"

r = client.interactions.create(model=MODEL, input="Bir cümlə ilə: OEE nədir?")
print("1) Mətn:", r.output_text)

tool = {
    "type": "function",
    "name": "get_downtime",
    "description": "Verilən tarixdə xəttin plansız dayanma dəqiqələrini qaytarır.",
    "parameters": {
        "type": "object",
        "properties": {"date": {"type": "string", "description": "YYYY-MM-DD"}},
        "required": ["date"],
    },
}
r = client.interactions.create(
    model=MODEL, input="15 oktyabr 2025-də nə qədər dayanma olub?", tools=[tool]
)
fc = next(s for s in r.steps if s.type == "function_call")
print("2) Alət çağırışı:", fc.name, fc.arguments)

r = client.interactions.create(
    model=MODEL,
    input=[{
        "type": "function_result",
        "name": fc.name,
        "call_id": fc.id,
        "result": [{"type": "text", "text": json.dumps({"downtime_min": 293, "top": "CUTTER konveyer dəyişimi"})}],
    }],
    tools=[tool],
    previous_interaction_id=r.id,
)
print("3) Yekun:", r.output_text)
