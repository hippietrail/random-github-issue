#!/bin/bash

# Update build timestamp in TypeScript file and HTML
BUILD_TIME=$(date -u +"%Y-%m-%dT%H:%M:%S.000Z")

# Update TypeScript file
sed -i '' "s/const BUILD_TIME = '[^']*'/const BUILD_TIME = '$BUILD_TIME'/" script.ts

# Update HTML file  
sed -i '' "s/data-build-time=\"[^\"]*\"/data-build-time=\"$BUILD_TIME\"/" index.html

# Compile TypeScript
tsc

echo "✅ Build completed at $BUILD_TIME"
echo "🔨 Updated both script.ts and index.html"
