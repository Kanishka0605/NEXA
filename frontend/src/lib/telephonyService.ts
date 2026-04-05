/**
 * Mock Telephony Service for handling WebRTC-based outbound calling simulation.
 * In a real application, this would interface with Twilio Voice Javascript SDK or Exotel.
 */

export class TelephonyService {
    private localStream: MediaStream | null = null;
    private peerConnection: RTCPeerConnection | null = null;
    private ws: WebSocket | null = null;
    public isConnected: boolean = false;
  
    constructor(private onCallStateChange: (state: string) => void) {}
  
    public async initiateOutboundCall(phoneNumber: string): Promise<boolean> {
      try {
        this.onCallStateChange("initializing");
        
        // 1. Get local audio
        this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // 2. Setup mock PeerConnection
        this.peerConnection = new RTCPeerConnection({
          iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
        });
        
        this.localStream.getTracks().forEach(track => {
          if (this.peerConnection && this.localStream) {
            this.peerConnection.addTrack(track, this.localStream);
          }
        });
  
        // 3. Connect to signaling/websocket server
        const wsUrl = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000/api/twilio/stream";
        this.ws = new WebSocket(wsUrl);
  
        this.ws.onopen = () => {
          this.isConnected = true;
          this.onCallStateChange("connected");
          console.log(`Mock outbound call to ${phoneNumber} connected successfully attached to stream.`);
        };
  
        this.ws.onmessage = (event) => {
          // Handle incoming audio or signaling data
          console.log("Received data from telephony server", event.data);
        };
  
        this.ws.onclose = () => {
          this.disconnect();
        };
  
        this.ws.onerror = (error) => {
          console.error("Telephony WebSocket Error:", error);
          this.disconnect();
        };
  
        return true;
      } catch (error) {
        console.error("Failed to initiate outbound call", error);
        this.onCallStateChange("failed");
        return false;
      }
    }
  
    public disconnect() {
      this.isConnected = false;
      this.onCallStateChange("disconnected");
      
      if (this.localStream) {
        this.localStream.getTracks().forEach(track => track.stop());
        this.localStream = null;
      }
      
      if (this.peerConnection) {
        this.peerConnection.close();
        this.peerConnection = null;
      }
  
      if (this.ws) {
        this.ws.close();
        this.ws = null;
      }
    }
}
