require('dotenv').config();
const express = require('express');
const axios = require('axios');
const bodyParser = require('body-parser');
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(bodyParser.json());

// Environment variables
const WEBEX_ACCESS_TOKEN = process.env.WEBEX_ACCESS_TOKEN;
const SHAREPOINT_URL = process.env.SHAREPOINT_URL || 'https://afiniti.sharepoint.com';
const HR_EMAIL = process.env.HR_EMAIL || 'hrhelpdesk@afiniti.com';
const TEST_EMAIL = process.env.TEST_EMAIL || 'ahsan.khan@afiniti.com';
const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'production';
const SERVER_DOMAIN = process.env.SERVER_DOMAIN || 'localhost';

// Get bot's own user ID
let BOT_USER_ID = '';

// Logging setup
const logsDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

const logStream = fs.createWriteStream(path.join(logsDir, 'app.log'), { flags: 'a' });
const errorStream = fs.createWriteStream(path.join(logsDir, 'error.log'), { flags: 'a' });

function log(message) {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] ${message}\n`;
    logStream.write(logMessage);
    if (NODE_ENV !== 'production') {
        console.log(logMessage);
    }
}

function errorLog(message) {
    const timestamp = new Date().toISOString();
    const errorMessage = `[${timestamp}] ERROR: ${message}\n`;
    errorStream.write(errorMessage);
    console.error(errorMessage);
}

const requestTypes = [
    "Benefits - PK",
    "Benefits - Romania", 
    "Benefits - Other Countries",
    "Benefits - Turkey",
    "Benefits - UK",
    "Benefits - US",
    "Company Policies",
    "Employment - Verification",
    "Global Travel Health Insurance",
    "HR Letters",
    "NUST Scholarship",
    "Office Access Request",
    "Others",
    "Payroll",
    "Performance Management",
    "Stock Options",
    "Trainings",
    "Update my Personal Information",
    "Visa and Relocations"
];

// Function to get bot's own user ID
async function getBotUserId() {
    try {
        const response = await axios.get('https://webexapis.com/v1/people/me', {
            headers: { 
                Authorization: `Bearer ${WEBEX_ACCESS_TOKEN}`
            }
        });
        BOT_USER_ID = response.data.id;
        log(`Bot user ID: ${BOT_USER_ID}`);
    } catch (error) {
        errorLog(`Error getting bot user ID: ${error.message}`);
    }
}

// Root endpoint
app.get('/', (req, res) => {
    res.json({ 
        message: 'HR Helpdesk Bot API',
        status: 'running',
        timestamp: new Date().toISOString(),
        environment: NODE_ENV,
        domain: SERVER_DOMAIN,
        version: '1.0.0',
        endpoints: {
            health: '/health',
            webhook: '/webhook'
        }
    });
});

// Enhanced health check endpoint
app.get('/health', (req, res) => {
    const healthCheck = {
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        version: '1.0.0',
        environment: NODE_ENV,
        domain: SERVER_DOMAIN,
        ssl: process.env.SSL_ENABLED === 'true',
        botUserId: BOT_USER_ID
    };
    
    res.status(200).json(healthCheck);
});

// Webhook endpoint - Updated to show initial form for any message
app.post('/webhook', async (req, res) => {
    try {
        log('Received webhook request');
        
        const { data } = req.body;
        if (!data || !data.id) {
            errorLog('Invalid webhook data');
            return res.status(400).send('Invalid data');
        }

        const messageId = data.id;
        
        // Get message details
        const messageResponse = await axios.get(
            `https://webexapis.com/v1/messages/${messageId}`,
            { 
                headers: { 
                    Authorization: `Bearer ${WEBEX_ACCESS_TOKEN}`,
                    'User-Agent': 'HR-HelpDesk-Bot/1.0.0'
                },
                timeout: 10000
            }
        );
        
        const message = messageResponse.data;
        const userId = message.personId;
        const userEmail = message.personEmail;
        const roomId = message.roomId;
        const messageText = message.text || '';

        // Ignore messages from the bot itself to prevent loops
        if (userId === BOT_USER_ID) {
            log(`Ignoring message from bot itself (prevent loop)`);
            return res.status(200).send('OK');
        }

        log(`Processing message from ${userEmail} in room ${roomId}: ${messageText.substring(0, 100)}`);

        // Check if it's a card action (JSON data)
        if (messageText.startsWith('{') && messageText.includes('action')) {
            try {
                const actionData = JSON.parse(messageText);
                log(`Parsed action data: ${JSON.stringify(actionData)}`);
                await handleCardAction(actionData, roomId, userId, userEmail);
            } catch (parseError) {
                errorLog(`Error parsing action data: ${parseError.message}`);
                await sendInitialForm(roomId);
            }
        } 
        // For ANY text message, show the initial form
        else {
            await sendInitialForm(roomId);
        }
        
        res.status(200).send('OK');
    } catch (error) {
        errorLog(`Webhook error: ${error.message}`);
        res.status(500).send('Error processing webhook');
    }
});

// UPDATED: Modified text as requested
async function sendInitialForm(roomId) {
    try {
        const adaptiveCard = {
            "type": "AdaptiveCard",
            "body": [
                {
                    "type": "TextBlock",
                    "text": "Welcome to afiniti HR Helpdesk",
                    "size": "Large",
                    "weight": "Bolder",
                    "wrap": true,
                    "horizontalAlignment": "center"
                },
                {
                    "type": "TextBlock",
                    "text": "To submit your query, please choose \"Service Request\" then let us know the details.",
                    "wrap": true,
                    "spacing": "medium",
                    "horizontalAlignment": "center"
                },
                {
                    "type": "TextBlock",
                    "text": "Service Request Details",
                    "size": "Medium",
                    "weight": "Bolder",
                    "spacing": "medium"
                },
                {
                    "type": "TextBlock",
                    "text": "(*) Means mandatory",
                    "size": "Small",
                    "color": "Attention",
                    "wrap": true,
                    "spacing": "small"
                },
                {
                    "type": "TextBlock",
                    "text": "Request Type (*)",
                    "weight": "Bolder",
                    "wrap": true,
                    "spacing": "small"
                },
                {
                    "type": "Input.ChoiceSet",
                    "id": "requestType",
                    "value": "Benefits - PK",
                    "choices": requestTypes.map(type => ({
                        "title": type,
                        "value": type
                    }))
                },
                {
                    "type": "TextBlock",
                    "text": "Summary of your request (*)",
                    "weight": "Bolder",
                    "wrap": true,
                    "spacing": "small"
                },
                {
                    "type": "Input.Text",
                    "id": "summary",
                    "placeholder": "Enter a brief summary of your request..."
                },
                {
                    "type": "TextBlock",
                    "text": "Description of your request",
                    "weight": "Bolder",
                    "wrap": true,
                    "spacing": "small"
                },
                {
                    "type": "Input.Text",
                    "id": "description",
                    "placeholder": "Provide additional details (optional)...",
                    "isMultiline": true
                }
            ],
            "actions": [
                {
                    "type": "Action.Submit",
                    "title": "Submit Request",
                    "data": {
                        "action": "submit_service_request"
                    }
                },
                {
                    "type": "Action.OpenUrl",
                    "title": "Open Guides",
                    "url": SHAREPOINT_URL
                }
            ],
            "$schema": "http://adaptivecards.io/schemas/adaptive-card.json",
            "version": "1.2"
        };

        const message = {
            "roomId": roomId,
            "markdown": "## 🤖 Afiniti HR Helpdesk\n\nTo submit your query, please choose \"Service Request\" then let us know the details.",
            "attachments": [
                {
                    "contentType": "application/vnd.microsoft.card.adaptive",
                    "content": adaptiveCard
                }
            ]
        };
        
        await sendMessage(roomId, message);
        log(`Sent adaptive card to room ${roomId}`);
    } catch (error) {
        errorLog(`Error sending adaptive card: ${error.message}`);
        errorLog(`Error details: ${JSON.stringify(error.response?.data || error)}`);
        // Fallback to simple text message
        await sendTextMessage(roomId, "## 🤖 Afiniti HR Helpdesk\n\nTo submit your query, please choose \"Service Request\" then let us know the details.");
    }
}

// Card action handler
async function handleCardAction(actionData, roomId, userId, userEmail) {
    const { action, requestType, summary, description } = actionData;
    
    try {
        log(`Handling card action: ${action} in room ${roomId}`);
        
        switch (action) {
            case 'submit_service_request':
                if (!requestType || !summary) {
                    await sendTextMessage(roomId, "❌ Please fill in all required fields marked with (*)");
                    await sendInitialForm(roomId);
                    return;
                }
                
                await processFormSubmission(roomId, userEmail, {
                    request_type: requestType,
                    summary: summary,
                    description: description || ''
                });
                break;
                
            default:
                log(`Unknown action: ${action}`);
                await sendTextMessage(roomId, "I didn't understand that action. Please type any message to see the options.");
        }
    } catch (error) {
        errorLog(`Card action error: ${error.message}`);
        await sendErrorMessage(roomId);
    }
}

// UPDATED: Success message as requested
async function processFormSubmission(roomId, userEmail, formData) {
    try {
        log(`Processing form submission for ${userEmail}: ${JSON.stringify(formData)}`);
        
        // Send confirmation email
        const emailResult = await sendConfirmationEmail(userEmail, formData);
        
        if (emailResult.success) {
            // UPDATED: New success message format
            const successMessage = `## ✅ HRHD bot has received your request. Kindly give a little time to process it. 🙂\n\nHR Helpdesk team has received your request. Thank you! 🙂\n\n**To recap, here's the information you shared:** 🎫\n\n- **Request Type:** ${formData.request_type}\n- **Summary:** ${formData.summary}\n${formData.description ? `- **Description:** ${formData.description}\n` : ''}`;
            
            await sendTextMessage(roomId, successMessage);
            log(`Form submitted successfully for user ${userEmail} in room ${roomId}`);
        } else {
            // Email failed but form was processed
            const successMessage = `## ⚠️ HRHD bot has received your request. Kindly give a little time to process it. 🙂\n\nHR Helpdesk team has received your request. Thank you! 🙂\n\n**To recap, here's the information you shared:** 🎫\n\n- **Request Type:** ${formData.request_type}\n- **Summary:** ${formData.summary}\n${formData.description ? `- **Description:** ${formData.description}\n` : ''}\n\n*Note: Confirmation email could not be sent, but your request has been recorded.*`;
            
            await sendTextMessage(roomId, successMessage);
            log(`Form submitted but email failed for user ${userEmail} in room ${roomId}`);
        }
        
    } catch (error) {
        errorLog(`Form submission error: ${error.message}`);
        await sendErrorMessage(roomId);
    }
}

// UPDATED: Improved email function with better error handling
// NEW: Microsoft Graph API email function
async function sendConfirmationEmail(userEmail, formData) {
    try {
        log(`🔔 Starting Microsoft Graph email process for: ${userEmail}`);
        
        // Use TEST_EMAIL for testing, otherwise use actual user email
        const toEmail = NODE_ENV === 'production' ? userEmail : TEST_EMAIL;
        log(`📨 Final recipient: ${toEmail} (original: ${userEmail})`);

        const emailMessage = {
            message: {
                subject: `HR HelpDesk Request: ${formData.summary.substring(0, 50)}${formData.summary.length > 50 ? '...' : ''}`,
                body: {
                    contentType: "HTML",
                    content: `
                        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                            <h2 style="color: #2c3e50;">HR HelpDesk Request Confirmation</h2>
                            <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; border-left: 4px solid #3498db;">
                                <h3 style="color: #2c3e50; margin-top: 0;">Request Details</h3>
                                <table style="width: 100%; border-collapse: collapse;">
                                    <tr>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6; font-weight: bold; width: 30%;">Request Type:</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6;">${formData.request_type}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6; font-weight: bold;">Summary:</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6;">${formData.summary}</td>
                                    </tr>
                                    ${formData.description ? `
                                    <tr>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6; font-weight: bold;">Description:</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6;">${formData.description}</td>
                                    </tr>
                                    ` : ''}
                                    <tr>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6; font-weight: bold;">Submitted By:</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6;">${userEmail}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6; font-weight: bold;">Submission Date:</td>
                                        <td style="padding: 8px; border-bottom: 1px solid #dee2e6;">${new Date().toLocaleString()}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px; font-weight: bold;">Ticket ID:</td>
                                        <td style="padding: 8px;">HR-${Date.now()}</td>
                                    </tr>
                                </table>
                            </div>
                            <div style="margin-top: 20px; padding: 15px; background: #e8f5e8; border-radius: 5px; border-left: 4px solid #4caf50;">
                                <p style="margin: 0; color: #2e7d32;">Your request has been received and will be processed by our HR team. You can expect a response within 24-48 hours.</p>
                            </div>
                        </div>
                    `
                },
                toRecipients: [
                    {
                        emailAddress: {
                            address: toEmail
                        }
                    }
                ],
                ccRecipients: [
                    {
                        emailAddress: {
                            address: HR_EMAIL
                        }
                    }
                ]
            },
            saveToSentItems: "true"
        };

        log('📤 Sending email via Microsoft Graph API...');
        
        // Send email using Microsoft Graph API
        const response = await axios.post(
            'https://graph.microsoft.com/v1.0/users/' + HR_EMAIL + '/sendMail',
            emailMessage,
            {
                headers: {
                    'Authorization': `Bearer ${process.env.GRAPH_API_TOKEN || WEBEX_ACCESS_TOKEN}`,
                    'Content-Type': 'application/json'
                },
                timeout: 30000
            }
        );

        log(`✅ Email sent successfully via Microsoft Graph! Status: ${response.status}`);
        return { success: true, messageId: `graph-${Date.now()}` };
        
    } catch (error) {
        errorLog(`❌ Microsoft Graph email failed: ${error.message}`);
        if (error.response) {
            errorLog(`📧 Graph API response: ${JSON.stringify(error.response.data)}`);
        }
        return { success: false, error: error.message };
    }
}
// Helper functions
async function sendTextMessage(roomId, text) {
    try {
        await axios.post('https://webexapis.com/v1/messages', {
            roomId: roomId,
            markdown: text
        }, {
            headers: { 
                Authorization: `Bearer ${WEBEX_ACCESS_TOKEN}`,
                'Content-Type': 'application/json'
            },
            timeout: 10000
        });
    } catch (error) {
        errorLog(`Error sending text message: ${error.message}`);
    }
}

async function sendErrorMessage(roomId) {
    await sendTextMessage(roomId, "## ❌ Error\n\nSorry, there was an error processing your request. Please try again or contact HR directly.");
}

async function sendMessage(roomId, messageContent) {
    try {
        log(`Sending message to room ${roomId}`);
        
        const response = await axios.post('https://webexapis.com/v1/messages', {
            roomId: roomId,
            markdown: messageContent.markdown,
            attachments: messageContent.attachments
        }, {
            headers: { 
                Authorization: `Bearer ${WEBEX_ACCESS_TOKEN}`,
                'Content-Type': 'application/json'
            },
            timeout: 10000
        });
        
        log(`Message sent successfully to room ${roomId}`);
        return response;
    } catch (error) {
        errorLog(`Error sending message to Webex: ${error.message}`);
        if (error.response) {
            errorLog(`Webex API response: ${JSON.stringify(error.response.data)}`);
        }
        throw error;
    }
}

// Test email endpoint for troubleshooting
app.post('/test-email', async (req, res) => {
    try {
        const { toEmail = TEST_EMAIL } = req.body;
        
        log(`🧪 Testing email to: ${toEmail}`);
        
        const testFormData = {
            request_type: "Test Request",
            summary: "This is a test email from HR Helpdesk Bot",
            description: "If you receive this email, the email system is working correctly."
        };
        
        const result = await sendConfirmationEmail(toEmail, testFormData);
        
        res.json({ 
            success: result.success, 
            message: result.success ? 'Test email sent successfully' : 'Test email failed',
            error: result.error,
            to: toEmail
        });
    } catch (error) {
        errorLog(`Test email error: ${error.message}`);
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// Debug endpoint to check SMTP settings
app.get('/debug-smtp', (req, res) => {
    const smtpConfig = {
        SMTP_HOST: process.env.SMTP_HOST || 'smtp.office365.com',
        SMTP_PORT: process.env.SMTP_PORT || 587,
        HR_EMAIL: process.env.HR_EMAIL,
        TEST_EMAIL: process.env.TEST_EMAIL,
        EMAIL_PASSWORD_SET: !!process.env.EMAIL_PASSWORD,
        NODE_ENV: process.env.NODE_ENV
    };
    
    log(`🔧 SMTP Config: ${JSON.stringify(smtpConfig)}`);
    
    res.json(smtpConfig);
});

// Initialize bot on startup
async function initializeBot() {
    await getBotUserId();
}

// Error handling middleware
app.use((error, req, res, next) => {
    errorLog(`Unhandled error: ${error.message}`);
    res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

app.listen(PORT, '0.0.0.0', async () => {
    await initializeBot();
    log(`🚀 HR HelpDesk Bot server started on port ${PORT}`);
    log(`🌍 Environment: ${NODE_ENV}`);
    log(`🔗 Domain: ${SERVER_DOMAIN}`);
    log(`🤖 Bot User ID: ${BOT_USER_ID}`);
    log(`📧 Test Email: ${TEST_EMAIL}`);
    log(`📧 HR Email: ${HR_EMAIL}`);
    log(`🔑 Email Password Set: ${!!process.env.EMAIL_PASSWORD}`);
    log(`🏥 Health check: http://localhost:${PORT}/health`);
    log(`🐛 Debug SMTP: http://localhost:${PORT}/debug-smtp`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    log('Received SIGTERM, shutting down gracefully');
    process.exit(0);
});

process.on('SIGINT', () => {
    log('Received SIGINT, shutting down gracefully');
    process.exit(0);
});
