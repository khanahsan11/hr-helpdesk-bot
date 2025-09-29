#!/bin/bash

# HR HelpDesk Bot Setup Script
echo "🚀 Starting HR HelpDesk Bot setup..."

# Update system
echo "📦 Updating system packages..."
sudo apt update && sudo apt upgrade -y

# Install Node.js 18.x
echo "📥 Installing Node.js 18.x..."
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PM2 globally
echo "📥 Installing PM2 process manager..."
sudo npm install -g pm2

# Install Nginx
echo "📥 Installing Nginx..."
sudo apt install nginx -y

# Install Certbot for SSL
echo "📥 Installing Certbot for SSL..."
sudo apt install certbot python3-certbot-nginx -y

# Create application directory
echo "📁 Creating application directory..."
sudo mkdir -p /var/www/hr-helpdesk-bot
sudo mkdir -p /var/www/hr-helpdesk-bot/scripts
sudo mkdir -p /var/www/hr-helpdesk-bot/logs

# Set ownership
sudo chown -R $USER:$USER /var/www/hr-helpdesk-bot

# Create SSL directory and generate DH parameters
echo "🔐 Setting up SSL security..."
sudo mkdir -p /etc/ssl/private
sudo mkdir -p /etc/ssl/certs

# Generate DH parameters (for stronger SSL)
if [ ! -f /etc/ssl/certs/dhparam.pem ]; then
    echo "Generating DH parameters (this may take a few minutes)..."
    sudo openssl dhparam -out /etc/ssl/certs/dhparam.pem 2048
fi

# Navigate to app directory
cd /var/www/hr-helpdesk-bot

echo "✅ Setup completed successfully!"
echo ""
echo "📋 Next steps:"
echo "1. Upload all files to /var/www/hr-helpdesk-bot/"
echo "2. Update .env file with your configuration"
echo "3. Run: chmod +x scripts/*.sh"
echo "4. Run: ./scripts/ssl-setup.sh your-domain.com"
echo "5. Run: ./scripts/deploy.sh"
