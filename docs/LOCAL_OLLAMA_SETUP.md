# Local Ollama & Qwen 3.5 Setup Guide (Windows)

**Target System Specifications:**
* **OS:** Windows 64-bit
* **CPU:** 13th Gen Intel(R) Core(TM) i7-13700 (16 Cores, 24 Logical Processors)
* **RAM:** 16 GB Physical Memory (~15.7 GB Usable)
* **GPU:** NVIDIA T400 4GB VRAM + Intel UHD Graphics 770

---

## 1. Hardware & Model Sizing Analysis

| Model | Quantization Footprint | VRAM / RAM Behavior on this Machine | Recommendation |
|-------|------------------------|-------------------------------------|----------------|
| **`qwen3.5:9b-q4_K_M`** (Primary) | ~6.6 GB | Exceeds the 4GB VRAM of the NVIDIA T400. Runs in **hybrid GPU/CPU offload mode** or CPU inference utilizing the 24 logical cores of the i7-13700 and 16GB system RAM. | Benchmark target; provides rich architectural reasoning. |
| **`qwen3.5:4b`** (Fallback) | ~3.3–4.0 GB | With runtime KV cache and Windows display overhead, the 4GB NVIDIA T400 will operate near peak VRAM capacity; may require partial layer offloading to system RAM if VRAM pressure occurs. | Use when faster token latency is required or under high system memory pressure. |

---

## 2. Step-by-Step Installation (PowerShell)

### Step 1: Install Ollama on Windows

Download and run the official Windows installer:

```powershell
# Option A: Official Web Download
Start-Process "https://ollama.com/download/OllamaSetup.exe"

# Option B: Winget package manager
winget install Ollama.Ollama
```

After installation completes, restart your PowerShell terminal to refresh your environment `PATH`.

### Step 2: Verify Ollama Service
Ensure Ollama is running on loopback port `11434`:

```powershell
# Check Ollama version
ollama --version

# Verify HTTP server response
Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags"
```

### Step 3: Pull Verified Working Model (Qwen 3.5 4B)

```powershell
ollama pull qwen3.5:4b
```

*(Optional Larger Model for machines with >= 12GB VRAM / 32GB RAM)*:
```powershell
ollama pull qwen3.5:9b-q4_K_M
```

Verify installed models:
```powershell
ollama list
```

---

## 3. Configure RepoGenie Environment

Copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

Review your `.env` settings:
```env
PORT=3001
HOST=127.0.0.1
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3.5:4b
OLLAMA_FALLBACK_MODEL=
OLLAMA_NUM_CTX=8192
OLLAMA_NUM_PREDICT=2048
OLLAMA_TIMEOUT_MS=120000
```

---

## 4. Run RepoGenie Backend & Frontend

Open two PowerShell windows or run concurrently:

### Terminal 1: RepoGenie Local Backend
```powershell
npm run server
```
Output:
```
[RepoGenie Backend] Running at http://127.0.0.1:3001
[RepoGenie Backend] Configured Ollama Model: qwen3.5:9b-q4_K_M
[RepoGenie Backend] Context Window: 8192 tokens
```

### Terminal 2: RepoGenie React Frontend
```powershell
npm run dev
```
Open your browser at `http://localhost:3000`.

---

## 5. Health & Smoke Test Verification

Run these verification commands in PowerShell to test your backend and Ollama connectivity:

```powershell
# 1. Backend Service Health
Invoke-RestMethod -Uri "http://127.0.0.1:3001/api/v1/health"

# 2. Ollama Provider & Model Inspection
Invoke-RestMethod -Uri "http://127.0.0.1:3001/api/v1/llm/status"

# 3. Controlled Inference Smoke Test
Invoke-RestMethod -Uri "http://127.0.0.1:3001/api/v1/llm/test" -Method Post -ContentType "application/json" -Body '{"prompt": "Explain what RepoGenie is in one sentence."}'
```

---

## 6. Remote vs Local Architecture Boundary

> **IMPORTANT ARCHITECTURAL NOTICE:**  
> An Ollama daemon running on your developer workstation (`127.0.0.1:11434`) **cannot** be called directly from a remotely deployed production site on Vercel or Cloud Run without a dedicated private network bridge.
>
> In production or hosted cloud environments, configure an OpenAI-compatible hosted model provider endpoint or deploy a containerized Ollama instance on Cloud Run with appropriate GPU/CPU sizing. Never expose your local laptop Ollama port directly to the public internet.
