#!/bin/bash

echo "Stopping and removing Oracle containers..."
docker-compose down -v

echo "Removing Oracle-related images (optional)..."
# Uncomment the line below if you want to remove the images as well
# docker rmi container-registry.oracle.com/database/express:21.3.0-xe grafana/k6:latest

echo "Pruning unused Docker resources..."
docker system prune -f

echo "Cleanup complete!"
