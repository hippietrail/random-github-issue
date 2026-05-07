#!/bin/bash

# Update build timestamp in TypeScript file
BUILD_TIME=$(date -u +"%Y-%m-%dT%H:%M:%S.000Z")
sed -i '' "s/const BUILD_TIME = '[^']*';/const BUILD_TIME = '$BUILD_TIME';/" script.ts

# Compile TypeScript
tsc

echo "✅ Build completed at $BUILD_TIME"
