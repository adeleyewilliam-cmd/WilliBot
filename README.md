# WilliBot

**A full-stack AI assistant with persistent memory, hybrid intelligence, and evidence-grounded source code analysis.**

## Overview

WilliBot is an independently developed AI assistant that combines large language model capabilities with deterministic Python-based analysis to deliver conversational intelligence, persistent contextual memory, and source code understanding.

The project explores how traditional software engineering techniques can complement generative AI to improve retrieval efficiency, response reliability, and technical reasoning.

## Core Features

- Real-time streaming AI responses.
- Persistent conversation history using SQLite.
- Automatic conversation memory summarization.
- Interactive project explorer with source code navigation.
- Abstract Syntax Tree (AST) based Python code analysis.
- Cross-file dependency and static call analysis.
- Deterministic retrieval for straightforward technical queries.
- Evidence-grounded responses with source file and line references.
- Citation range validation.
- Markdown, mathematical notation, and syntax-highlighted code rendering.
- Secret-detection and workspace access safeguards.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Python, FastAPI |
| Database | SQLite |
| AI Infrastructure | NVIDIA API |
| Language Model | NVIDIA Nemotron |
| Code Intelligence | Python AST, static analysis, dependency graphs |
| Communication | REST API and streaming responses |

## System Architecture

```text
React + TypeScript Frontend
            |
       FastAPI Backend
            |
    Hybrid Intelligence Layer
       /          |          \
  SQLite      Project       NVIDIA
  Memory    Intelligence      LLM
                 |
         AST and Dependency
              Analysis
```

## Engineering Approach

WilliBot uses a hybrid architecture that combines deterministic computation with generative reasoning.

Rather than relying exclusively on an LLM for every technical request, the system can retrieve source-level evidence and resolve certain queries locally, reducing unnecessary inference requests.

The project intelligence layer supports static code inspection, cross-file relationships, targeted evidence retrieval, and citation validation.

## Installation

### Backend

```bash
python -m venv venv
pip install -r requirements.txt
```

Create a `.env` file using `.env.example` as a template and provide your NVIDIA API key.

Start the backend:

```bash
python -m uvicorn server:app --reload --host 127.0.0.1 --port 8000
```

### Frontend

```bash
cd willibot-web
npm install
npm run dev
```

Open:

- Frontend: http://localhost:5173
- Backend API: http://127.0.0.1:8000
- API documentation: http://127.0.0.1:8000/docs

## Current Development Status

**Version 3.5 — Functional development prototype**

The current implementation focuses on conversational intelligence, persistent memory, hybrid retrieval, and evidence-grounded project analysis.

## Development Roadmap

- Intelligent multi-model routing.
- Advanced retrieval and indexing.
- Automated evaluation and benchmarking.
- Agentic software engineering workflows.
- Document and scientific data analysis.
- Expanded language support for static code analysis.
- Production authentication and deployment infrastructure.

## Security and Limitations

WilliBot is currently intended for local development. Production authentication and comprehensive security auditing have not yet been implemented.

Relevant retrieved source code may be transmitted to the configured external AI provider during inference. Static analysis and citation validation do not guarantee semantic correctness.

## Author

**Adeleye William**

MSc Physics (Distinction)

Independent AI application developer with interests in LLM engineering, scientific computing, computational physics, and intelligent software systems.

## Application Showcase

### 1. Main Interface
Modern conversational AI workspace with persistent conversation history.

![Main Interface](screenshots/01-interface.png)

### 2. Scientific and Mathematical Reasoning
Quantum mechanics derivations with LaTeX mathematical rendering.

![Scientific Reasoning A](screenshots/02-scientific-reasoning%20part%20a.png)

![Scientific Reasoning B](screenshots/02-scientific-reasoning%20part%20b.png)

### 3. Project Intelligence
Local source-code exploration, keyword search and precise line references.

![Project Intelligence](screenshots/03-project-intelligence.png)

### 4. Hybrid Codebase Intelligence
Cross-file architectural analysis with source-level citations.

![Hybrid Intelligence A](screenshots/04-hybrid-intelligence%201.png)

![Hybrid Intelligence B](screenshots/04-hybrid-intelligence%202.webp)

### 5. Deterministic Intelligence
Static source-code retrieval without LLM inference for supported queries.

![Deterministic Lookup](screenshots/05-deterministic-lookup.webp)
