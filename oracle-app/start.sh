#!/bin/bash

echo "============================================"
echo "Oracle Database Load Testing Setup"
echo "============================================"
echo ""

# Check if .env exists
if [ ! -f .env ]; then
    echo "Creating .env file from template..."
    cp .env.example .env
    echo "⚠️  Please edit .env and add your NEW_RELIC_LICENSE_KEY"
    echo ""
    read -p "Press Enter to continue or Ctrl+C to edit .env first..."
fi

echo "Starting Oracle Database and Load Testing Environment..."
echo ""
echo "This will:"
echo "  1. Start Oracle Database XE 21c (CDB + PDB)"
echo "  2. Initialize schema and seed data"
echo "  3. Start Node.js application with New Relic APM"
echo "  4. Start background job scheduler"
echo "  5. Begin continuous load testing with K6"
echo ""
echo "⏱️  Initial startup takes 2-3 minutes for Oracle DB initialization"
echo ""

docker-compose up --build

echo ""
echo "============================================"
echo "Environment stopped"
echo "============================================"
