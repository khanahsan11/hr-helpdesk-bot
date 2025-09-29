#!/bin/bash

# HR HelpDesk Bot Deployment Script
echo "🚀 Starting HR HelpDesk Bot deployment..."

# Navigate to app directory
cd /var/www/hr-helpdesk-bot

# Check if domain is configured
DOMAIN=$(grep -o 'SERVER_DOMAIN=[^"]*' .env | cut -d '=' -f2)

if [ -z "$DOMAIN" ]; then
    echo "⚠️  Warning: SERVER_DOMAIN not set in .env file"
    echo "ℹ️   SSL may not be properly configured"
else
    echo "🌐 Domain configured: $DOMAIN"
fi

# Install/update dependencies
echo "📦 Installing dependencies..."
npm install --production

# Create logs directory if not exists
mkdir -p logs

# Set proper permissions
chmod 755 scripts/*.sh
chmod 644 .env

# Restart application with PM2
echo "🔄 Restarting application with PM2..."
pm2 delete hr-helpdesk-bot 2>/dev/null || true

# Start with environment variables
pm2 start index.js --name hr-helpdesk-bot --log logs/app.log --error logs/error.log --time

# Save PM2 configuration
pm2 save

# Setup PM2 startup script
echo "🔧 Setting up PM2 startup script..."
pm2 startup | tail -1 | bash

# Wait for application to start
echo "⏳ Waiting for application to start..."
sleep 5

# Test application health
echo "🧪 Testing application health..."
curl -f http://localhost:3000/health > /dev/null 2>&1

if [ $? -eq 0 ]; then
    echo "✅ Application health check passed"
else
    echo "❌ Application health check failed"
    echo "📋 Check logs: pm2 logs hr-helpdesk-bot"
    exit 1
fi

# Test SSL if domain is configured
if [ -n "$DOMAIN" ]; then
    echo "🔒 Testing SSL configuration..."
    curl -f https://$DOMAIN/health > /dev/null 2>&1
    
    if [ $? -eq 0 ]; then
        echo "✅ SSL health check passed"
    else
        echo "⚠️  SSL health check failed (may be normal if domain not pointing to server yet)"
    fi
fi

echo "🎉 Deployment completed successfully!"
echo ""
echo "📊 Application Status:"
pm2 status hr-helpdesk-bot
echo ""
echo "🔍 View logs: pm2 logs hr-helpdesk-bot"
echo "🌐 Health check: https://$DOMAIN/health"
echo "🤖 Webhook URL: https://$DOMAIN/webhook"
echo "🔄 To restart: pm2 restart hr-helpdesk-bot"
