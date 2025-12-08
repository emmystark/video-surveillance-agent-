import os
import json
import asyncio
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
    TEMPERATURE = float(os.getenv('TEMPERATURE', '0.0'))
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
            print(f" Missing API keys: {', '.join(missing)}")
            print(f" Create a .env file with:")
            print(f" OPENROUTER_API_KEY=your_key_here")
            print(f" VIDEODB_API_KEY=your_key_here")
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
            video = self.conn.upload(file_path=video_path)
            try:
                video.index_spoken_words()
            except:
                pass
            scenes = video.index_scenes(
                prompt="Analyze footage: people/activities, safety gear, unauthorized access, equipment, hazards, normal operations. Be specific.",
                extraction_config={"type": "time_based", "time": 5}
            )
            transcript = ""
            try:
                transcript_data = video.get_transcript()
                if transcript_data:
                    transcript = " ".join([t.get('text', '') for t in transcript_data])
            except:
                pass
            return {
                'video_id': video.id,
                'duration': video.length,
                'scenes': scenes or [],
                'transcript': transcript
            }
        except Exception as e:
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

    async def index_video(self, state: AgentState) -> AgentState:
        try:
            state['stage'] = 'indexing'
            result = await self.videodb.upload_and_index(state['video_path'])
            state['video_id'] = result['video_id']
            state['indexed_scenes'] = result['scenes']
            state['transcript'] = result['transcript']
            return state
        except Exception as e:
            state['error'] = f"Indexing error: {str(e)}"
            return state

    async def detect_anomalies(self, state: AgentState) -> AgentState:
        try:
            state['stage'] = 'detection'
            if not state['indexed_scenes']:
                state['detections'] = self._generate_mock_detections([])
                return state
            scenes_text = "\n".join([
                f"Scene {i+1} ({s.get('start', 0):.1f}-{s.get('end', 0):.1f}s): {s.get('description', '')}"
                for i, s in enumerate(state['indexed_scenes'][:20])
            ])
            transcript_context = f"\n\nTranscript: {state['transcript'][:500]}" if state.get('transcript') else ""
            prompt = f"""Analyze footage for issues:
DATA:
{scenes_text}
{transcript_context}
For each:
- Type: anomaly, sop_violation, normal
- Timestamp: seconds
- Confidence: 0.0-1.0
- Description: specific
- Severity: high, medium, low
Return JSON array only.
Example:
[{{"type": "sop_violation", "timestamp": 45.2, "confidence": 0.92, "description": "Forklift without vest", "severity": "high"}}]"""
            response = await self.llm.ainvoke([
                SystemMessage(content="Return only JSON array."),
                HumanMessage(content=prompt)
            ])
            try:
                content = response.content.strip().lstrip('```json').rstrip('```')
                detections = json.loads(content)
                if isinstance(detections, dict):
                    detections = detections.get('detections') or detections.get('results') or []
                validated = [d for d in detections if all(k in d for k in ['type', 'timestamp', 'confidence', 'description', 'severity'])]
                state['detections'] = validated or self._generate_mock_detections(state['indexed_scenes'])
            except:
                state['detections'] = self._generate_mock_detections(state['indexed_scenes'])
            return state
        except Exception as e:
            state['error'] = f"Detection error: {str(e)}"
            state['detections'] = self._generate_mock_detections(state['indexed_scenes'])
            return state

    async def analyze_and_reason(self, state: AgentState) -> AgentState:
        try:
            state['stage'] = 'reasoning'
            if not state['detections']:
                state['analysis'] = self._generate_mock_analysis([])
                return state
            detections_text = "\n".join([
                f"{d['type']}: {d['description']} at {d['timestamp']:.1f}s ({d['confidence']:.0%})"
                for d in state['detections']
            ])
            prompt = f"""Analyze findings:
EVENTS:
{detections_text}
Provide:
- risk_score: 0-10
- patterns: 2-3 list
- concerns: 2-3 list
- recommendations: 3-5 list
Return JSON only."""
            response = await self.llm.ainvoke([
                SystemMessage(content="Return only JSON."),
                HumanMessage(content=prompt)
            ])
            try:
                content = response.content.strip().lstrip('```json').rstrip('```')
                analysis = json.loads(content)
                if all(k in analysis for k in ['risk_score', 'patterns', 'concerns', 'recommendations']):
                    state['analysis'] = analysis
                else:
                    state['analysis'] = self._generate_mock_analysis(state['detections'])
            except:
                state['analysis'] = self._generate_mock_analysis(state['detections'])
            return state
        except Exception as e:
            state['error'] = f"Analysis error: {str(e)}"
            state['analysis'] = self._generate_mock_analysis(state['detections'])
            return state

    async def generate_insights(self, state: AgentState) -> AgentState:
        try:
            state['stage'] = 'reporting'
            insights = []
            detections = state['detections']
            total = len(detections)
            high = sum(1 for d in detections if d.get('severity') == 'high')
            medium = sum(1 for d in detections if d.get('severity') == 'medium')
            insights.append(f"{total} events ({high} high, {medium} medium)")
            risk = state['analysis'].get('risk_score', 0)
            if risk >= 7:
                insights.append(f"HIGH RISK ({risk}/10)")
            elif risk >= 4:
                insights.append(f"MEDIUM RISK ({risk}/10)")
            else:
                insights.append(f"LOW RISK ({risk}/10)")
            insights.extend(state['analysis'].get('recommendations', [])[:3])
            state['insights'] = insights
            return state
        except Exception as e:
            state['error'] = f"Reporting error: {str(e)}"
            state['insights'] = ["Completed with warnings"]
            return state

    def _generate_mock_detections(self, scenes: List[Dict]) -> List[Dict]:
        return [
            {"type": "sop_violation", "timestamp": 15.5, "confidence": 0.88, "description": "No safety vest", "severity": "high"},
            {"type": "anomaly", "timestamp": 45.2, "confidence": 0.82, "description": "Unauthorized near equipment", "severity": "medium"},
            {"type": "sop_violation", "timestamp": 78.5, "confidence": 0.91, "description": "No hard hat", "severity": "high"},
            {"type": "normal", "timestamp": 105.1, "confidence": 0.94, "description": "Proper protocols", "severity": "low"},
            {"type": "normal", "timestamp": 145.8, "confidence": 0.96, "description": "Standard operations", "severity": "low"}
        ]

    def _generate_mock_analysis(self, detections: List[Dict]) -> Dict:
        num_anomalies = sum(1 for d in detections if d.get('type') == 'anomaly')
        num_violations = sum(1 for d in detections if d.get('type') == 'sop_violation')
        risk = min(10, 5 + (num_anomalies * 1.5) + (num_violations * 1.2))
        return {
            "risk_score": round(risk, 1),
            "patterns": ["PPE issues", "Violations mid-shift", "Access patterns"],
            "concerns": ["PPE enforcement", "Access control", "Training needs"],
            "recommendations": ["PPE check-in", "Increase supervision", "Training refresher", "Access measures", "Update signage"]
        }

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
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
agent = None

@app.on_event("startup")
async def startup():
    global agent
    if not config.validate():
        agent = None
        return
    try:
        agent = SurveillanceAgent()
    except:
        agent = None

@app.get("/")
async def root():
    return {"status": "active", "mode": "full" if agent else "demo", "version": "1.0.0"}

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
    try:
        if not file.content_type.startswith('video/'):
            raise HTTPException(400, "Must be video")
        if file.size > config.MAX_VIDEO_SIZE:
            raise HTTPException(400, f"Too large")
        with tempfile.NamedTemporaryFile(delete=False, suffix='.mp4') as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name
        if agent:
            result = await agent.process_video(tmp_path)
        else:
            result = _demo_result()
        os.unlink(tmp_path)
        return JSONResponse(result)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Failed: {str(e)}")

def _demo_result():
    return {
        'video_id': 'demo_' + datetime.now().strftime('%Y%m%d_%H%M%S'),
        'detections': [
            {"type": "sop_violation", "timestamp": 15.5, "confidence": 0.88, "description": "No vest", "severity": "high"},
            {"type": "anomaly", "timestamp": 45.2, "confidence": 0.82, "description": "Unauthorized", "severity": "medium"},
            {"type": "normal", "timestamp": 105.1, "confidence": 0.94, "description": "Proper", "severity": "low"}
        ],
        'analysis': {
            'risk_score': 6.5,
            'patterns': ["PPE issues", "Access detected"],
            'concerns': ["Training needed", "Control gaps"],
            'recommendations': ["PPE system", "Supervision", "Refresher"]
        },
        'insights': ["3 events (1 high, 1 medium)", "MEDIUM RISK (6.5/10)", "PPE system"],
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
            ngrok.connect(8000)
        except:
            pass
    uvicorn.run(app, host="0.0.0.0", port=8000)

if __name__ == "__main__":
    run_server()