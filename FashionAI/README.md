Docker setup for Fashion AI project
==================================

Files created:
- docker-compose.yml
- backend/node-api/Dockerfile
- backend/fastapi-ai/Dockerfile
- frontend/Dockerfile
- backend/node-api/.env.example
- backend/fastapi-ai/.env.example

How to use (place these files at your project root):
1. Move this 'docker_setup' folder into your project root so that folder structure matches:
   - frontend/               (your frontend source)
   - backend/
     - node-api/             (your node api source)
     - fastapi-ai/          (your fastapi ai source)
     - database/
2. Copy the example env files to real .env files and edit:
   - cp backend/node-api/.env.example backend/node-api/.env
   - cp backend/fastapi-ai/.env.example backend/fastapi-ai/.env
   Edit DB credentials and secrets if needed.

3. Download or place your dataset into:
   - backend/fastapi-ai/data/

4. Run docker-compose:
   - docker-compose up --build
   Services:
   - Frontend -> http://localhost:5173
   - Node API -> http://localhost:3001
   - FastAPI -> http://localhost:8000
   - Postgres -> 5432

Notes:
- The Postgres container will execute SQL files placed in backend/database/migrations on first start.
- If your frontend is not Vite-based, update frontend Dockerfile accordingly.
- If Node API uses a different start script, update the CMD in its Dockerfile.

If you want, I can automatically inject these Dockerfiles into your project archive and give you a small zip with only docker setup files placed at root. Reply 'inject into repo' and I'll patch the merged repo and give you that updated archive.
