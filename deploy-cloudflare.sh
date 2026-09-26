#!/bin/bash
set -e

echo "=========================================="
echo "🎬 Deploying DarfinWatch to Cloudflare"
echo "=========================================="

echo ""
echo "Step 1: Check Cloudflare Authentication..."
if ! npx wrangler whoami > /dev/null 2>&1; then
    echo "⚠️ Belum login ke Cloudflare. Membuka login browser..."
    npx wrangler login
fi

echo "✅ Cloudflare Authenticated."

echo ""
echo "Step 2: Deploying Signaling Worker (Durable Objects)..."
cd worker
npx wrangler deploy
WORKER_URL=$(npx wrangler deployments list 2>/dev/null | grep -o 'https://[^ ]*workers.dev' | head -1 || echo "")
cd ..

echo "✅ Worker deployed successfully!"
if [ -n "$WORKER_URL" ]; then
    echo "🌐 Signaling Worker URL: $WORKER_URL"
    WS_URL=$(echo "$WORKER_URL" | sed 's/https:/wss:/')
    echo "🔗 WebSocket URL: $WS_URL"
fi

echo ""
echo "=========================================="
echo "🎉 Backend Signaling Cloudflare Aktif!"
echo "Sekarang hubungkan repo git ke Cloudflare Pages"
echo "dan set env: NEXT_PUBLIC_SIGNALING_URL=$WS_URL"
echo "=========================================="
