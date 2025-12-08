from dotenv import load_dotenv
import os

load_dotenv()

print("\n🔍 Checking API Keys...\n")

# Check OpenAI
openai_key = os.getenv('OPENAI_API_KEY')
if openai_key:
    print(f"✅ OpenAI Key Found")
    print(f"   Length: {len(openai_key)} characters")
    print(f"   Starts with: {openai_key[:10]}...")
    print(f"   Valid format: {'✓' if openai_key.startswith('sk-') else '✗'}")
else:
    print("❌ OpenAI Key NOT FOUND")

print()

# Check VideoDB
videodb_key = os.getenv('VIDEODB_API_KEY')
if videodb_key:
    print(f"✅ VideoDB Key Found")
    print(f"   Length: {len(videodb_key)} characters")
    print(f"   Starts with: {videodb_key[:10]}...")
else:
    print("❌ VideoDB Key NOT FOUND")

print("\n" + "="*50)
if openai_key and videodb_key:
    print("✅ All keys configured!")
else:
    print("⚠️  Please add missing keys to .env file")
print("="*50 + "\n")