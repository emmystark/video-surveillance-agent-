import os
import json
import asyncio
import re
from typing import TypedDict, List, Dict, Any
from datetime import datetime
import tempfile
import videodb
from dotenv import load_dotenv
load_dotenv()
from langchain_openai import ChatOpenAI
from langgraph.graph import StateGraph, END
from langchain_core.messages import HumanMessage, SystemMessage
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

# =============================================================================
# CONFIGURATION
# =============================================================================
class Config:
    OPENROUTER_API_KEY = os.getenv('OPENROUTER_API_KEY', '')
    VIDEODB_API_KEY = os.getenv('VIDEODB_API_KEY', '')
    NGROK_AUTH_TOKEN = os.getenv('NGROK_AUTH_TOKEN', '')
    MODEL_NAME = os.getenv('MODEL_NAME', 'gpt-4o-mini')
    TEMPERATURE = float(os.getenv('TEMPERATURE', '0.3'))  # Increased for variety
    MAX_VIDEO_SIZE = 500 * 1024 * 1024
    ANOMALY_CONFIDENCE_THRESHOLD = float(os.getenv('ANOMALY_THRESHOLD', '0.75'))
    SOP_VIOLATION_THRESHOLD = float(os.getenv('SOP_THRESHOLD', '0.80'))

    @classmethod
    def validate(cls):
        missing = []
        if not cls.OPENROUTER_API_KEY:
            missing.append('OPENROUTER_API_KEY')
        if not cls.VIDEODB_API_KEY:
            missing.append('VIDEODB_API_KEY')
        if missing:
            print(f"❌ Missing API keys: {', '.join(missing)}")
            print(f"📝 Create a .env file with:")
            print(f"   OPENROUTER_API_KEY=your_key_here")
            print(f"   VIDEODB_API_KEY=your_key_here")
            return False
        return True

config = Config()

# =============================================================================
# STATE DEFINITION
# =============================================================================
class AgentState(TypedDict):
    video_path: str
    video_id: str
    indexed_scenes: List[Dict]
    transcript: str
    detections: List[Dict]
    analysis: Dict
    insights: List[str]
    error: str | None
    stage: str

# =============================================================================
# VIDEODB MANAGER
# =============================================================================
class VideoDBManager:
    def __init__(self):
        if not config.VIDEODB_API_KEY:
            raise ValueError("VideoDB API key not found")
        self.conn = videodb.connect(api_key=config.VIDEODB_API_KEY)

    async def upload_and_index(self, video_path: str) -> Dict:
        try:
            print(f"📤 Uploading video to VideoDB...")
            video = self.conn.upload(file_path=video_path)
            print(f"✅ Video uploaded: {video.id}")
            
            # Index spoken words
            try:
                video.index_spoken_words()
                print(f"🎤 Indexed spoken words")
            except Exception as e:
                print(f"⚠️ Could not index spoken words: {e}")
            
            # Index scenes with better granularity
            print(f"🎬 Indexing scenes...")
            scenes = video.index_scenes(
                prompt="""Analyze this surveillance footage comprehensively. For each scene identify:
                - People present and their activities
                - Safety equipment usage (helmets, vests, gloves, goggles, etc.)
                - Unauthorized access or unusual behavior patterns
                - Equipment operation and potential hazards
                - Any deviations from standard operating procedures
                Be specific and detailed in descriptions.""",
                extraction_config={"type": "time_based", "time": 3}  # 3-second intervals
            )
            
            # Get transcript
            transcript = ""
            try:
                transcript_data = video.get_transcript()
                if transcript_data:
                    transcript = " ".join([
                        f"[{t.get('start', 0):.1f}s] {t.get('text', '')}" 
                        for t in transcript_data
                    ])
                    print(f"📝 Transcript extracted: {len(transcript)} chars")
            except Exception as e:
                print(f"⚠️ No transcript available: {e}")
            
            num_scenes = len(scenes) if scenes else 0
            print(f"✅ Indexing complete:")
            print(f"   - Video ID: {video.id}")
            print(f"   - Duration: {video.length}s")
            print(f"   - Scenes: {num_scenes}")
            
            return {
                'video_id': video.id,
                'duration': video.length,
                'scenes': scenes or [],
                'transcript': transcript
            }
        except Exception as e:
            print(f"❌ Indexing failed: {str(e)}")
            raise Exception(f"Indexing failed: {str(e)}")

# =============================================================================
# ANALYSIS NODES
# =============================================================================
class SurveillanceAgent:
    def __init__(self):
        if not config.OPENROUTER_API_KEY:
            raise ValueError("OpenRouter API key not found")
        
        self.llm = ChatOpenAI(
            model=config.MODEL_NAME,
            temperature=config.TEMPERATURE,
            api_key=config.OPENROUTER_API_KEY,
            base_url="https://openrouter.ai/api/v1"
        )
        self.videodb = VideoDBManager()
        self.graph = self._build_graph()
        print(f"✅ SurveillanceAgent initialized with model: {config.MODEL_NAME}")

    def _extract_json_from_response(self, content: str) -> Any:
        """Extract JSON from LLM response, handling various formats"""
        content = content.strip()
        
        # Try different cleaning approaches
        patterns = [
            (r'```json\s*(.*?)\s*```', 1),
            (r'```\s*(.*?)\s*```', 1),
            (r'\[.*\]', 0),
            (r'\{.*\}', 0),
        ]
        
        for pattern, group in patterns:
            match = re.search(pattern, content, re.DOTALL)
            if match:
                try:
                    json_str = match.group(group) if group > 0 else match.group(0)
                    data = json.loads(json_str)
                    return data
                except json.JSONDecodeError:
                    continue
        
        # Last resort: try parsing entire content
        try:
            return json.loads(content)
        except:
            return None

    async def index_video(self, state: AgentState) -> AgentState:
        try:
            print(f"\n{'='*60}")
            print(f"🎥 STAGE 1: INDEXING VIDEO")
            print(f"{'='*60}")
            
            state['stage'] = 'indexing'
            result = await self.videodb.upload_and_index(state['video_path'])
            
            state['video_id'] = result['video_id']
            state['indexed_scenes'] = result['scenes']
            state['transcript'] = result['transcript']
            
            print(f"✅ Indexing complete: {len(state['indexed_scenes'])} scenes")
            return state
        except Exception as e:
            print(f"❌ Indexing error: {str(e)}")
            state['error'] = f"Indexing error: {str(e)}"
            return state

    async def detect_anomalies(self, state: AgentState) -> AgentState:
        try:
            print(f"\n{'='*60}")
            print(f"🔍 STAGE 2: DETECTING ANOMALIES")
            print(f"{'='*60}")
            
            state['stage'] = 'detection'
            
            if not state['indexed_scenes']:
                print(f"⚠️ No scenes indexed, cannot detect anomalies")
                state['detections'] = []
                return state
            
            # Use ALL scenes, not just first 20
            scenes_text = "\n".join([
                f"Scene {i+1} ({s.get('start', 0):.1f}-{s.get('end', 0):.1f}s): {s.get('description', '')}"
                for i, s in enumerate(state['indexed_scenes'])
            ])
            
            transcript_context = ""
            if state.get('transcript'):
                transcript_context = f"\n\nAudio Transcript:\n{state['transcript'][:1000]}"
            
            prompt = f"""Analyze this surveillance footage and identify ALL significant events.

FOOTAGE SCENES:
{scenes_text}
{transcript_context}

CRITICAL INSTRUCTIONS:
1. Analyze EVERY scene carefully
2. Identify anomalies, SOP violations, and normal activities
3. Return a JSON array with ALL detected events
4. Each event MUST have these exact fields:
   - "type": "anomaly" OR "sop_violation" OR "normal"
   - "timestamp": number (seconds, e.g., 45.2)
   - "confidence": number 0.0-1.0 (e.g., 0.92)
   - "description": string (specific details)
   - "severity": "high" OR "medium" OR "low"

Return ONLY the JSON array, no markdown, no explanation.

Example:
[
  {{"type": "sop_violation", "timestamp": 15.5, "confidence": 0.88, "description": "Worker operating machinery without safety helmet", "severity": "high"}},
  {{"type": "anomaly", "timestamp": 45.2, "confidence": 0.82, "description": "Unauthorized person detected in restricted area", "severity": "medium"}},
  {{"type": "normal", "timestamp": 67.8, "confidence": 0.95, "description": "Standard loading dock operations with proper safety equipment", "severity": "low"}}
]"""

            print(f"🤖 Sending {len(state['indexed_scenes'])} scenes to LLM for analysis...")
            
            response = await self.llm.ainvoke([
                SystemMessage(content="You are a surveillance analysis system. Return ONLY valid JSON arrays."),
                HumanMessage(content=prompt)
            ])
            
            print(f"📥 Received response from LLM")
            
            # Extract JSON
            detections = self._extract_json_from_response(response.content)
            
            # Handle both list and dict responses
            if isinstance(detections, dict):
                for key in ['detections', 'results', 'events', 'items']:
                    if key in detections and isinstance(detections[key], list):
                        detections = detections[key]
                        break
            
            # Validate detections
            validated = []
            if isinstance(detections, list):
                required_keys = {'type', 'timestamp', 'confidence', 'description', 'severity'}
                
                for d in detections:
                    if isinstance(d, dict) and required_keys.issubset(d.keys()):
                        try:
                            # Ensure proper types
                            d['timestamp'] = float(d['timestamp'])
                            d['confidence'] = float(d['confidence'])
                            d['type'] = str(d['type']).lower()
                            d['severity'] = str(d['severity']).lower()
                            validated.append(d)
                        except (ValueError, TypeError):
                            continue
            
            state['detections'] = validated
            
            if validated:
                print(f"✅ Successfully detected {len(validated)} events:")
                for d in validated:
                    print(f"   - {d['type'].upper()} at {d['timestamp']:.1f}s: {d['description'][:50]}...")
            else:
                print(f"⚠️ No valid detections parsed from LLM response")
                print(f"📄 Raw response: {response.content[:200]}...")
            
            return state
            
        except Exception as e:
            print(f"❌ Detection error: {str(e)}")
            state['error'] = f"Detection error: {str(e)}"
            state['detections'] = []
            return state

    async def analyze_and_reason(self, state: AgentState) -> AgentState:
        try:
            print(f"\n{'='*60}")
            print(f"🧠 STAGE 3: ANALYZING & REASONING")
            print(f"{'='*60}")
            
            state['stage'] = 'reasoning'
            
            detections = state.get('detections', [])
            
            if not detections:
                print(f"⚠️ No detections to analyze")
                state['analysis'] = {
                    "risk_score": 0.0,
                    "patterns": ["No significant events detected in footage"],
                    "concerns": ["Limited visibility or activity in video"],
                    "recommendations": ["Verify camera positioning", "Review video quality"]
                }
                return state
            
            # Build detailed context
            detections_text = "\n".join([
                f"- {d['type'].upper()} at {d['timestamp']:.1f}s: {d['description']} "
                f"(confidence: {d['confidence']:.0%}, severity: {d['severity']})"
                for d in detections
            ])
            
            prompt = f"""Analyze these surveillance findings and provide a comprehensive security assessment.

DETECTED EVENTS ({len(detections)} total):
{detections_text}

Provide a detailed analysis as a JSON object with these EXACT keys:
- "risk_score": number from 0.0 (no risk) to 10.0 (critical risk)
- "patterns": array of 2-4 identified patterns or trends (strings)
- "concerns": array of 2-4 specific safety/security concerns (strings)
- "recommendations": array of 3-5 actionable recommendations (strings)

Return ONLY the JSON object, no markdown, no explanation.

Example:
{{
  "risk_score": 7.5,
  "patterns": ["Multiple PPE violations during afternoon shift", "Unauthorized access attempts in Zone 3"],
  "concerns": ["Inadequate safety equipment enforcement", "Security gaps in restricted areas"],
  "recommendations": ["Implement mandatory PPE checkpoints", "Increase supervisor presence", "Install additional access controls"]
}}"""

            print(f"🤖 Sending analysis request to LLM...")
            
            response = await self.llm.ainvoke([
                SystemMessage(content="You are a security analyst. Return ONLY valid JSON objects."),
                HumanMessage(content=prompt)
            ])
            
            print(f"📥 Received analysis from LLM")
            
            # Extract and validate
            analysis_data = self._extract_json_from_response(response.content)
            
            # If list, take first item
            if isinstance(analysis_data, list) and len(analysis_data) > 0:
                analysis_data = analysis_data[0]
            
            required_keys = {'risk_score', 'patterns', 'concerns', 'recommendations'}
            
            if isinstance(analysis_data, dict) and required_keys.issubset(analysis_data.keys()):
                state['analysis'] = analysis_data
                print(f"✅ Analysis complete:")
                print(f"   - Risk Score: {analysis_data['risk_score']}/10")
                print(f"   - Patterns: {len(analysis_data['patterns'])}")
                print(f"   - Concerns: {len(analysis_data['concerns'])}")
                print(f"   - Recommendations: {len(analysis_data['recommendations'])}")
            else:
                # Create basic analysis from detections
                state['analysis'] = self._create_basic_analysis(detections)
                print(f"⚠️ Using basic analysis (LLM parsing failed)")
            
            return state
            
        except Exception as e:
            print(f"❌ Analysis error: {str(e)}")
            state['error'] = f"Analysis error: {str(e)}"
            state['analysis'] = self._create_basic_analysis(state.get('detections', []))
            return state

    def _create_basic_analysis(self, detections: List[Dict]) -> Dict:
        """Create basic analysis from detections when LLM analysis fails"""
        if not detections:
            return {
                "risk_score": 0.0,
                "patterns": [],
                "concerns": [],
                "recommendations": []
            }
        
        high = sum(1 for d in detections if d.get('severity') == 'high')
        medium = sum(1 for d in detections if d.get('severity') == 'medium')
        anomalies = sum(1 for d in detections if d.get('type') == 'anomaly')
        violations = sum(1 for d in detections if d.get('type') == 'sop_violation')
        
        # Calculate risk score
        risk = min(10.0, (high * 2.5) + (medium * 1.2) + (anomalies * 1.5) + (violations * 1.8))
        
        patterns = [f"{len(detections)} total events detected"]
        if violations > 0:
            patterns.append(f"{violations} SOP violation(s) identified")
        if anomalies > 0:
            patterns.append(f"{anomalies} anomalous behavior(s) detected")
        
        concerns = []
        if high > 0:
            concerns.append(f"{high} high-severity event(s) require immediate attention")
        if violations > 2:
            concerns.append("Multiple safety protocol deviations observed")
        if not concerns:
            concerns.append("Minor issues detected, standard monitoring recommended")
        
        recommendations = []
        if high > 0:
            recommendations.append("Review and address high-severity events immediately")
        if violations > 1:
            recommendations.append("Implement additional safety training programs")
        if anomalies > 0:
            recommendations.append("Investigate anomalous activities for security threats")
        if not recommendations:
            recommendations.append("Maintain current monitoring protocols")
        
        return {
            "risk_score": round(risk, 1),
            "patterns": patterns[:4],
            "concerns": concerns[:4],
            "recommendations": recommendations[:5]
        }

    async def generate_insights(self, state: AgentState) -> AgentState:
        try:
            print(f"\n{'='*60}")
            print(f"📊 STAGE 4: GENERATING INSIGHTS")
            print(f"{'='*60}")
            
            state['stage'] = 'reporting'
            insights = []
            
            detections = state['detections']
            total = len(detections)
            high = sum(1 for d in detections if d.get('severity') == 'high')
            medium = sum(1 for d in detections if d.get('severity') == 'medium')
            
            # Event summary
            insights.append(f"Detected {total} events: {high} high-severity, {medium} medium-severity")
            
            # Risk assessment
            risk = state['analysis'].get('risk_score', 0)
            if risk >= 7:
                insights.append(f"⚠️ HIGH RISK LEVEL ({risk}/10) - Immediate action required")
            elif risk >= 4:
                insights.append(f"⚠️ MEDIUM RISK LEVEL ({risk}/10) - Review and monitor")
            else:
                insights.append(f"✅ LOW RISK LEVEL ({risk}/10) - Normal operations")
            
            # Add top recommendations
            recommendations = state['analysis'].get('recommendations', [])
            insights.extend(recommendations[:3])
            
            state['insights'] = insights
            
            print(f"✅ Generated {len(insights)} insights")
            for i, insight in enumerate(insights, 1):
                print(f"   {i}. {insight}")
            
            return state
            
        except Exception as e:
            print(f"❌ Reporting error: {str(e)}")
            state['error'] = f"Reporting error: {str(e)}"
            state['insights'] = ["Analysis completed with warnings"]
            return state

    def _build_graph(self) -> StateGraph:
        workflow = StateGraph(AgentState)
        
        workflow.add_node("index", self.index_video)
        workflow.add_node("detect", self.detect_anomalies)
        workflow.add_node("analyze", self.analyze_and_reason)
        workflow.add_node("report", self.generate_insights)
        
        workflow.set_entry_point("index")
        workflow.add_edge("index", "detect")
        workflow.add_edge("detect", "analyze")
        workflow.add_edge("analyze", "report")
        workflow.add_edge("report", END)
        
        return workflow.compile()

    async def process_video(self, video_path: str) -> Dict:
        print(f"\n{'='*60}")
        print(f"🎬 STARTING VIDEO ANALYSIS")
        print(f"{'='*60}")
        print(f"📹 Video: {video_path}")
        
        initial_state: AgentState = {
            'video_path': video_path,
            'video_id': '',
            'indexed_scenes': [],
            'transcript': '',
            'detections': [],
            'analysis': {},
            'insights': [],
            'error': None,
            'stage': 'init'
        }
        
        final_state = await self.graph.ainvoke(initial_state)
        
        detections = final_state['detections']
        summary = {
            'totalAnomalies': sum(1 for d in detections if d.get('type') == 'anomaly'),
            'sopViolations': sum(1 for d in detections if d.get('type') == 'sop_violation'),
            'normalActivities': sum(1 for d in detections if d.get('type') == 'normal'),
            'riskScore': final_state['analysis'].get('risk_score', 0)
        }
        
        print(f"\n{'='*60}")
        print(f"✅ ANALYSIS COMPLETE")
        print(f"{'='*60}")
        print(f"📊 Summary:")
        print(f"   - Video ID: {final_state['video_id']}")
        print(f"   - Total Events: {len(detections)}")
        print(f"   - Anomalies: {summary['totalAnomalies']}")
        print(f"   - SOP Violations: {summary['sopViolations']}")
        print(f"   - Normal Activities: {summary['normalActivities']}")
        print(f"   - Risk Score: {summary['riskScore']}/10")
        if final_state.get('error'):
            print(f"   - Errors: {final_state['error']}")
        print(f"{'='*60}\n")
        
        return {
            'video_id': final_state['video_id'],
            'detections': detections,
            'analysis': final_state['analysis'],
            'insights': final_state['insights'],
            'summary': summary,
            'error': final_state.get('error')
        }

# =============================================================================
# FASTAPI APP
# =============================================================================
app = FastAPI(title="Video Surveillance Insight", version="1.0.0")
app.add_middleware(
    CORSMiddleware, 
    allow_origins=["*"], 
    allow_credentials=True, 
    allow_methods=["*"], 
    allow_headers=["*"]
)

agent = None

@app.on_event("startup")
async def startup():
    global agent
    print(f"\n{'='*60}")
    print(f"🚀 STARTING SERVER")
    print(f"{'='*60}")
    
    if not config.validate():
        print(f"⚠️ Running in DEMO mode (missing API keys)")
        agent = None
        return
    
    try:
        agent = SurveillanceAgent()
        print(f"✅ Agent initialized successfully")
    except Exception as e:
        print(f"❌ Agent initialization failed: {e}")
        agent = None
    
    print(f"{'='*60}\n")

@app.get("/")
async def root():
    return {
        "status": "active", 
        "mode": "full" if agent else "demo", 
        "version": "1.0.0",
        "model": config.MODEL_NAME if agent else "none"
    }

@app.get("/health")
async def health():
    return {
        "status": "healthy",
        "agent_initialized": agent is not None,
        "openrouter_configured": bool(config.OPENROUTER_API_KEY),
        "videodb_configured": bool(config.VIDEODB_API_KEY),
        "model": config.MODEL_NAME
    }

@app.post("/analyze")
async def analyze_video(file: UploadFile = File(...)):
    print(f"\n{'='*60}")
    print(f"📥 NEW VIDEO UPLOAD")
    print(f"{'='*60}")
    print(f"   Filename: {file.filename}")
    print(f"   Content-Type: {file.content_type}")
    print(f"   Size: {file.size / (1024*1024):.2f} MB" if file.size else "Unknown size")
    
    try:
        if not file.content_type.startswith('video/'):
            raise HTTPException(400, "File must be a video")
        
        if file.size and file.size > config.MAX_VIDEO_SIZE:
            raise HTTPException(400, f"File too large (max {config.MAX_VIDEO_SIZE/(1024*1024):.0f}MB)")
        
        # Save to temporary file
        with tempfile.NamedTemporaryFile(delete=False, suffix='.mp4') as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name
        
        print(f"✅ Saved to: {tmp_path}")
        
        if agent:
            print(f"🤖 Processing with AI agent...")
            result = await agent.process_video(tmp_path)
        else:
            print(f"⚠️ No agent available, returning demo result")
            result = _demo_result()
        
        # Cleanup
        try:
            os.unlink(tmp_path)
        except:
            pass
        
        return JSONResponse(result)
        
    except HTTPException:
        raise
    except Exception as e:
        print(f"❌ Analysis failed: {str(e)}")
        raise HTTPException(500, f"Analysis failed: {str(e)}")

def _demo_result():
    """Demo result when agent is not available"""
    return {
        'video_id': 'demo_' + datetime.now().strftime('%Y%m%d_%H%M%S'),
        'detections': [
            {"type": "sop_violation", "timestamp": 15.5, "confidence": 0.88, "description": "Worker without safety vest in active zone", "severity": "high"},
            {"type": "anomaly", "timestamp": 45.2, "confidence": 0.82, "description": "Unauthorized access attempt detected", "severity": "medium"},
            {"type": "normal", "timestamp": 105.1, "confidence": 0.94, "description": "Standard operations with proper protocols", "severity": "low"}
        ],
        'analysis': {
            'risk_score': 6.5,
            'patterns': ["PPE compliance issues", "Unauthorized access detected"],
            'concerns': ["Safety training gaps", "Access control weaknesses"],
            'recommendations': ["Implement PPE verification system", "Increase supervisor presence", "Conduct safety training refresher"]
        },
        'insights': ["Detected 3 events: 1 high-severity, 1 medium-severity", "⚠️ MEDIUM RISK LEVEL (6.5/10) - Review and monitor", "Implement PPE verification system"],
        'summary': {'totalAnomalies': 1, 'sopViolations': 1, 'normalActivities': 1, 'riskScore': 6.5},
        'error': None
    }

# =============================================================================
# MAIN
# =============================================================================
def run_server():
    import uvicorn
    
    if config.NGROK_AUTH_TOKEN:
        try:
            from pyngrok import ngrok
            ngrok.set_auth_token(config.NGROK_AUTH_TOKEN)
            public_url = ngrok.connect(8000)
            print(f"🌐 Public URL: {public_url}")
        except:
            pass
    
    uvicorn.run(app, host="0.0.0.0", port=8000)

if __name__ == "__main__":
    run_server()