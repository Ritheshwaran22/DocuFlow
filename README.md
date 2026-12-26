# DocuFlow AWS

Production-ready, event-driven **AI Contract & Offer-Letter Risk Auditor** built on **FastAPI**, **Amazon S3**, **Amazon DynamoDB**, **AWS Lambda**, **Google Gemini (`google-genai`)**, and **Next.js (App Router)**.

Users upload a contract, NDA, or employment offer letter from the Vercel-hosted web UI. The FastAPI backend records a `PROCESSING` job in DynamoDB and stores the raw PDF in S3 under `incoming/{job_id}/{filename}`. S3 triggers a Python 3.11 Lambda worker that extracts text with `pypdf`, runs a legal-ops red-flag audit via Gemini, and writes the structured risk report (or error message) back to DynamoDB while the frontend polls every 2 seconds.

> [!NOTE]
> **Gemini Model & SDK Note:** As of December 1, 2026, `gemini-2.5-flash` is deprecated and no longer selectable in Google AI Studio (API traffic routes to `gemini-3.5-flash-lite`). DocuFlow defaults to **`gemini-helium`** via the current **`google-genai >= 3.8.0` Interactions API** (`response_format` with `type: "text"`, `mime_type: "application/json"`, and `schema: ExtractedDocument.model_json_schema()`). Override the model at any time with the `GEMINI_MODEL` environment variable.

## Architecture

```mermaid
flowchart LR
    User["User Browser"] --> FE["Next.js Frontend (Vercel)"]
    FE -->|"POST /upload (PDF)"| Caddy["Caddy HTTPS Proxy (EC2)"]
    FE -->|"GET /jobs/{job_id} (poll 2s)"| Caddy
    Caddy --> API["FastAPI Backend (Docker on EC2)"]
    API -->|"1. PutItem (PROCESSING)"| DDB[("Amazon DynamoDB")]
    API -->|"2. PutObject incoming/{job_id}/{file}"| S3[("Amazon S3")]
    S3 -->|"3. ObjectCreated Trigger (.pdf)"| Lambda["AWS Lambda Worker (Python 3.11)"]
    Lambda -->|"4. GetObject (PDF bytes)"| S3
    Lambda -->|"5. Extract text (pypdf) + JSON"| Gemini["Gemini API (gemini-helium)"]
    Lambda -->|"6. UpdateItem (COMPLETED / FAILED)"| DDB
    API -->|"GetItem"| DDB
```

## Monorepo Structure

```text
DocuFlow/
├── backend/                  # FastAPI API + EC2 Dockerfile
│   ├── app/
│   │   ├── aws_clients.py    # boto3 factories (IAM role credential chain)
│   │   ├── config.py         # Environment-driven Pydantic settings
│   │   ├── main.py           # /health, /upload, /jobs/{job_id}, CORS
│   │   └── models.py         # API request/response schemas
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
├── lambda_worker/            # Serverless S3-triggered PDF extractor
│   ├── handler.py            # Lambda handler & pipeline helpers
│   ├── schema.py             # Strict Pydantic ExtractedDocument schema
│   ├── Dockerfile            # Lambda container image option
│   ├── build_zip.sh          # Linux/macOS ZIP packager
│   ├── build_zip.ps1         # Windows ZIP packager
│   └── requirements.txt
├── frontend/                 # Next.js (App Router) + TypeScript + Tailwind v4
│   ├── src/
│   │   ├── app/              # layout.tsx, globals.css, page.tsx
│   │   ├── components/       # UploadDropzone, JobStatusBadge, ExtractionResult
│   │   └── lib/              # API client & TypeScript types
│   ├── package.json
│   └── .env.example
├── tests/                    # Pytest suite using moto (@mock_aws) + mocked Gemini
│   ├── conftest.py
│   ├── test_backend.py
│   └── test_lambda_worker.py
├── .github/workflows/ci.yml  # Runs pytest on every push and pull request
├── pyproject.toml
└── README.md
```

## Contract Audit JSON Schema

Every processed agreement is strictly validated against `ExtractedDocument` (`lambda_worker/schema.py`, `extra="forbid"`):

```json
{
  "document_type": "Employment Offer Letter",
  "parties_involved": ["Northstar AI Labs Inc.", "Priya Nair"],
  "effective_date_or_duration": "Effective 2027-01-18, at-will employment",
  "risk_level": "HIGH",
  "risk_score": 82,
  "executive_summary": "Competitive compensation package, but includes an overbroad 18-month non-compete, off-hours IP capture, and a 24-month bonus clawback.",
  "red_flags": [
    {
      "clause_title": "18-Month Global Non-Compete",
      "severity": "HIGH",
      "explanation": "Restricts joining competing software or AI firms worldwide without paid garden leave.",
      "negotiation_tip": "Ask to remove the clause or narrow it to named direct competitors for 6 months with paid garden leave."
    }
  ],
  "key_obligations": [
    "Provide 90 days written notice before voluntary resignation."
  ]
}
```

## AWS Setup Guide

Replace `<REGION>`, `<BUCKET_NAME>`, `<TABLE_NAME>`, and `<ACCOUNT_ID>` with your own values. Never commit AWS access keys or `GEMINI_API_KEY` to Git.

### 1. Create the Amazon S3 Bucket

1. Open **S3 → Create bucket**.
2. Choose a globally unique bucket name (e.g., `docuflow-uploads-prod-123456`) and your AWS region (e.g., `us-east-1`).
3. Keep **Block all public access** enabled and enable default encryption (**SSE-S3**).
4. *(Optional)* Add a **Lifecycle rule** scoped to prefix `incoming/` to expire raw PDFs after 7–30 days to minimize storage costs.

### 2. Create the Amazon DynamoDB Table

1. Open **DynamoDB → Tables → Create table**.
2. Table name: `docuflow-jobs`
3. Partition key: `job_id` (Type: **String**) — no sort key required.
4. Table settings: **Customize settings → Capacity mode: On-demand**.
5. Create the table.

### 3. Create Least-Privilege IAM Roles

#### A. EC2 Backend Instance Role (`DocuFlowBackendEC2Role`)

1. Open **IAM → Roles → Create role → AWS service → EC2**.
2. Attach an inline policy (`DocuFlowBackendPolicy`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "UploadIncomingPdfs",
      "Effect": "Allow",
      "Action": ["s3:PutObject"],
      "Resource": "arn:aws:s3:::<BUCKET_NAME>/incoming/*"
    },
    {
      "Sid": "ManageJobRecords",
      "Effect": "Allow",
      "Action": [
        "dynamodb:PutItem",
        "dynamodb:GetItem",
        "dynamodb:UpdateItem"
      ],
      "Resource": "arn:aws:dynamodb:<REGION>:<ACCOUNT_ID>:table/<TABLE_NAME>"
    }
  ]
}
```

#### B. Lambda Execution Role (`DocuFlowLambdaWorkerRole`)

1. Open **IAM → Roles → Create role → AWS service → Lambda**.
2. Attach AWS managed policy **`AWSLambdaBasicExecutionRole`** (CloudWatch Logs).
3. Attach an inline policy (`DocuFlowWorkerPolicy`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadIncomingPdfs",
      "Effect": "Allow",
      "Action": ["s3:GetObject"],
      "Resource": "arn:aws:s3:::<BUCKET_NAME>/incoming/*"
    },
    {
      "Sid": "UpdateJobStatus",
      "Effect": "Allow",
      "Action": ["dynamodb:UpdateItem"],
      "Resource": "arn:aws:dynamodb:<REGION>:<ACCOUNT_ID>:table/<TABLE_NAME>"
    }
  ]
}
```

### 4. Package & Deploy the Lambda Worker

Choose **Option A (ZIP package)** or **Option B (Container Image via ECR)**:

#### Option A: Build a Python 3.11 Deployment ZIP

- **macOS / Linux:**
  ```bash
  chmod +x lambda_worker/build_zip.sh
  ./lambda_worker/build_zip.sh
  ```
- **Windows (PowerShell):**
  ```powershell
  ./lambda_worker/build_zip.ps1
  ```

Create the Lambda function in **AWS Lambda → Create function**:
- Runtime: **Python 3.11** (Architecture: `x86_64`)
- Execution role: `DocuFlowLambdaWorkerRole`
- Upload `lambda_worker/lambda_package.zip`
- Handler: `handler.lambda_handler`

#### Option B: Deploy as a Container Image

```bash
aws ecr create-repository --repository-name docuflow-lambda-worker --region <REGION>
aws ecr get-login-password --region <REGION> | \
  docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com

docker build -t docuflow-lambda-worker ./lambda_worker
docker tag docuflow-lambda-worker:latest <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/docuflow-lambda-worker:latest
docker push <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/docuflow-lambda-worker:latest
```

Create the Lambda function using **Container image**, selecting the pushed ECR image.

#### Configure Lambda Settings & S3 Trigger

1. **General configuration**: Memory `512 MB`, Timeout `60 seconds`.
2. **Environment variables**:
   - `DYNAMODB_TABLE` = `<TABLE_NAME>`
   - `GEMINI_API_KEY` = your Google AI Studio API key *(for production, prefer storing this in AWS Secrets Manager or SSM Parameter Store)*
   - `GEMINI_MODEL` = `gemini-helium` *(optional; default)*
   - `MAX_TEXT_CHARS` = `120000` *(optional; default)*
3. **Add trigger → S3**:
   - Bucket: `<BUCKET_NAME>`
   - Event types: **All object create events (`s3:ObjectCreated:*`)**
   - Prefix: `incoming/`
   - Suffix: `.pdf`
   - Acknowledge the recursive invocation notice (safe because this worker never writes back to S3).

### 5. Deploy the FastAPI Backend on EC2 + Caddy (HTTPS)

1. Launch an **Ubuntu 24.04 LTS** `t3.small` (or `t3.micro`) EC2 instance in `<REGION>`.
2. Under **Advanced details → IAM instance profile**, attach `DocuFlowBackendEC2Role`.
3. Configure the **Security Group** inbound rules:
   - TCP `22` (SSH) — restrict to your IP
   - TCP `80` (HTTP) — `0.0.0.0/0` (for ACME certificate challenges & HTTPS redirect)
   - TCP `443` (HTTPS) — `0.0.0.0/0`
   - *(Keep port `8000` closed publicly; Caddy proxies localhost traffic to FastAPI.)*
4. Point a DNS `A` record (e.g., `api.yourdomain.com`) to the EC2 instance's Elastic IP.
5. SSH into the instance, install Docker and Caddy, and run the backend container:

```bash
# Build & run FastAPI bound strictly to loopback
git clone <your-repo-url> docuflow && cd docuflow
docker build -t docuflow-backend ./backend

docker run -d \
  --name docuflow-backend \
  --restart unless-stopped \
  -p 127.0.0.1:8000:8000 \
  -e S3_BUCKET_NAME="<BUCKET_NAME>" \
  -e DYNAMODB_TABLE="<TABLE_NAME>" \
  -e AWS_REGION="<REGION>" \
  -e CORS_ORIGINS="https://<your-project>.vercel.app" \
  docuflow-backend
```

6. Configure `/etc/caddy/Caddyfile` for automatic TLS via Let's Encrypt:

```caddy
api.yourdomain.com {
    reverse_proxy 127.0.0.1:8000
}
```

7. Reload Caddy and verify HTTPS health:

```bash
sudo systemctl reload caddy
curl https://api.yourdomain.com/health
```

### 6. Deploy the Frontend on Vercel

1. Import the repository into **Vercel**.
2. Set **Root Directory** to `frontend`.
3. Add environment variable:
   - `NEXT_PUBLIC_API_URL` = `https://api.yourdomain.com` *(no trailing slash)*
4. Deploy.
5. Copy the final Vercel production domain into `CORS_ORIGINS` on the EC2 container and restart it if it changed.

## Local Development & Testing

### Run the Automated Test Suite (No AWS or Gemini API Calls Required)

```bash
python -m venv .venv
# Windows: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate

pip install -r backend/requirements.txt -r lambda_worker/requirements.txt
pip install "moto[s3,dynamodb]>=5.0.0" "pytest>=8.0.0" "httpx>=0.27.0"
pytest
```

### Run Backend Locally

```bash
export S3_BUCKET_NAME="your-dev-bucket"
export DYNAMODB_TABLE="docuflow-jobs"
export AWS_REGION="us-east-1"
export CORS_ORIGINS="http://localhost:3000"
uvicorn backend.app.main:app --reload --port 8000
```

### Run Frontend Locally

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.
