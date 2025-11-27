# Quick Start Guide

## Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- Anthropic API key (https://console.anthropic.com)

## Step-by-Step Setup

### 1. Backend Setup

```bash
# Navigate to backend folder
cd backend

# Install dependencies
npm install

# Create .env file
cat <<EOF > .env
ANTHROPIC_API_KEY=your_api_key_here
# Optional: change model if your account has access to Sonnet/Opus
ANTHROPIC_MODEL=claude-3-haiku-20240307
EOF

# Start the server
npm run dev
```

The backend should now be running on `http://localhost:3000`

### 2. Frontend Setup

**Option A: Simple File Opening**
- Just open `frontend/index.html` in your browser
- Note: You may need to adjust the API_BASE URL in the HTML if CORS issues occur

**Option B: Using a Local Server (Recommended)**

```bash
# Using Python
cd frontend
python -m http.server 8000

# Or using Node.js http-server
npx http-server -p 8000
```

Then open `http://localhost:8000` in your browser.

### 3. Using the Application

1. **Get your SleekCMS Pub Token**
   - From the SleekCMS dashboard, copy your pub token
   - It might look like: `1ez9d/mifjfl46` or a full URL like `https://pub.sleekcms.com/1ez9d/mifjfl46`

2. **Enter the Token**
   - Paste your token in the input field at the top
   - Click "Connect"

3. **Start Chatting**
   - Ask questions about your website
   - The AI will use your website data to answer

4. **End Session**
   - Click "End Session" when done
   - This clears all conversation history

## Troubleshooting

### Backend won't start
- Make sure port 3000 is not in use
- Check that all dependencies are installed: `npm install`
- Verify your `.env` file exists and has `ANTHROPIC_API_KEY`

### Frontend can't connect to backend
- Make sure backend is running on port 3000
- Check browser console for CORS errors
- If using file:// protocol, use a local server instead

### API errors
- Verify your Anthropic API key is correct
- Pick a model your plan supports (default `claude-3-haiku-20240307` works on evaluation access)
- Check that you have credits/quotas available
- Look at backend console for detailed error messages

### SleekCMS connection fails
- Verify your pub token is correct
- Check the token format (might need full URL or just tag)
- Check backend console for API response details

## Testing

Test the backend health endpoint:
```bash
curl http://localhost:3000/health
```

Should return: `{"status":"ok"}`

