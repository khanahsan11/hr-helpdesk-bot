#!/bin/bash

# SSL Setup Script for HR HelpDesk Bot
DOMAIN=$1

if [ -z "$DOMAIN" ]; then
    echo "❌ Usage: ./ssl-setup.sh <your-domain.com>"
    exit 1
fi

echo "🔐 Setting up SSL for domain: $DOMAIN"

# Create Nginx configuration
echo "📝 Creating Nginx configuration..."
sudo tee /etc/nginx/sites-available/hr-helpdesk-bot > /dev/null <<EOF
server {
    listen 80;
    server_name $DOMAIN;
    
    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "no-referrer-when-downgrade" always;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        
        # Timeout settings
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
    
    location /health {
        proxy_pass http://localhost:3000/health;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        allow all;
    }
    
    # Security - block sensitive files
    location ~ /\.(?!well-known) {
        deny all;
    }
    
    location ~ /\.env {
        deny all;
        return 404;
    }
}
EOF

# Enable the site
sudo ln -sf /etc/nginx/sites-available/hr-helpdesk-bot /etc/nginx/sites-enabled/

# Remove default Nginx site
sudo rm -f /etc/nginx/sites-enabled/default

# Test Nginx configuration
echo "🧪 Testing Nginx configuration..."
sudo nginx -t

if [ $? -eq 0 ]; then
    echo "✅ Nginx configuration test passed"
    
    # Restart Nginx
    sudo systemctl restart nginx
    sudo systemctl enable nginx
    
    # Get SSL certificate from Let's Encrypt
    echo "📜 Obtaining SSL certificate from Let's Encrypt..."
    sudo certbot --nginx -d $DOMAIN --non-interactive --agree-tos --email admin@$DOMAIN --redirect
    
    if [ $? -eq 0 ]; then
        echo "✅ SSL certificate obtained successfully!"
        
        # Create SSL renewal hook
        sudo tee /etc/letsencrypt/renewal-hooks/deploy/restart-nginx.sh > /dev/null <<'EOF'
#!/bin/bash
echo "🔁 Restarting Nginx after certificate renewal..."
systemctl restart nginx
EOF
        
        sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/restart-nginx.sh
        
        # Test SSL renewal
        echo "🧪 Testing certificate renewal..."
        sudo certbot renew --dry-run
        
        echo "✅ SSL setup completed successfully!"
        echo "🌐 Your application is now available at: https://$DOMAIN"
        echo "🤖 Webhook URL: https://$DOMAIN/webhook"
        
    else
        echo "❌ Failed to obtain SSL certificate"
        exit 1
    fi
else
    echo "❌ Nginx configuration test failed"
    exit 1
fi
