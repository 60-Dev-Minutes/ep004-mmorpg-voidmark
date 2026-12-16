#!/bin/bash
set -e

echo "Building the local game before replacing the running app..."
docker compose up --build -d

echo "Done. Game running at http://localhost:4173"
