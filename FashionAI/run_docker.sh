#!/usr/bin/env bash
# Quick launcher (runs docker-compose up)
set -e
echo "Make sure you placed this folder at the project root so paths to frontend/ and backend/ are correct."
docker-compose up --build
