'use client';

import { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import dynamic from 'next/dynamic';

// 动态导入 ReactBootstrap 组件以避免 SSR 问题
const Container = dynamic(() => import('react-bootstrap/Container'), { ssr: false });
const Row = dynamic(() => import('react-bootstrap/Row'), { ssr: false });
const Col = dynamic(() => import('react-bootstrap/Col'), { ssr: false });
const Card = dynamic(() => import('react-bootstrap/Card'), { ssr: false });
const Form = dynamic(() => import('react-bootstrap/Form'), { ssr: false });
const Button = dynamic(() => import('react-bootstrap/Button'), { ssr: false });
const Badge = dynamic(() => import('react-bootstrap/Badge'), { ssr: false });

interface Message {
  id: string;
  user: string;
  text: string;
  type: 'text' | 'image' | 'video';
  fileUrl?: string;
  timestamp: Date;
}

interface User {
  id: string;
  name: string;
}

export default function ChatApp() {
  const [username, setUsername] = useState('');
  const [isJoined, setIsJoined] = useState(false);
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isJoined) {
      socketRef.current = io('http://localhost:3001', {
        transports: ['websocket', 'polling'],
      });

      socketRef.current.on('connect', () => {
        console.log('Connected to server');
        socketRef.current?.emit('join', username);
      });

      socketRef.current.on('message', (msg: Message) => {
        setMessages((prev) => [...prev, { ...msg, timestamp: new Date(msg.timestamp) }]);
      });

      socketRef.current.on('users', (userList: User[]) => {
        setUsers(userList);
      });

      socketRef.current.on('user-joined', (user: User) => {
        setUsers((prev) => [...prev, user]);
      });

      socketRef.current.on('user-left', (userId: string) => {
        setUsers((prev) => prev.filter((u) => u.id !== userId));
      });

      return () => {
        socketRef.current?.disconnect();
      };
    }
  }, [isJoined, username]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleJoin = () => {
    if (username.trim()) {
      setIsJoined(true);
    }
  };

  const handleSendMessage = async () => {
    if (!message.trim() && !file) return;

    if (file) {
      await uploadFile();
    } else if (message.trim()) {
      const newMessage: Message = {
        id: Date.now().toString(),
        user: username,
        text: message,
        type: 'text',
        timestamp: new Date(),
      };
      socketRef.current?.emit('message', newMessage);
      setMessage('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const uploadFile = async () => {
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        const fileType = file.type.startsWith('image') ? 'image' : 'video';
        
        const newMessage: Message = {
          id: Date.now().toString(),
          user: username,
          text: file.name,
          type: fileType,
          fileUrl: data.url,
          timestamp: new Date(),
        };
        
        socketRef.current?.emit('message', newMessage);
        setFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    } catch (error) {
      console.error('Upload failed:', error);
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (selectedFile.type.startsWith('image/') || selectedFile.type.startsWith('video/')) {
        setFile(selectedFile);
      } else {
        alert('请选择图片或视频文件');
      }
    }
  };

  if (!isJoined) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light">
        <Card className="p-4 shadow" style={{ maxWidth: '450px', width: '100%' }}>
          <Card.Body>
            <div className="text-center mb-4">
              <h2 className="mb-2">💬 欢迎来到聊天室</h2>
              <p className="text-muted">输入用户名开始实时聊天</p>
            </div>
            <Form>
              <Form.Group className="mb-3">
                <Form.Label className="fw-bold">用户名</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="请输入你的用户名"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  onKeyPress={handleKeyPress}
                  size="lg"
                />
              </Form.Group>
              <Button 
                variant="primary" 
                className="w-100" 
                size="lg"
                onClick={handleJoin}
                disabled={!username.trim()}
              >
                进入聊天室
              </Button>
            </Form>
            <div className="mt-4 text-center">
              <small className="text-muted">
                支持文本、图片和视频消息
              </small>
            </div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-vh-100 bg-light">
      <Container fluid className="py-3">
        <Row>
          <Col md={9} className="mb-3 mb-md-0">
            <Card className="h-100 shadow">
              <Card.Header className="bg-primary text-white d-flex justify-content-between align-items-center">
                <h5 className="mb-0">💬 聊天室 - {username}</h5>
                <Badge bg="light" text="dark">{users.length} 在线</Badge>
              </Card.Header>
              <Card.Body className="d-flex flex-column" style={{ height: 'calc(100vh - 200px)' }}>
                <div className="flex-grow-1 overflow-auto mb-3" style={{ maxHeight: '60vh' }}>
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`mb-3 message-animation ${msg.user === username ? 'text-end' : 'text-start'}`}
                    >
                      <div className="d-inline-block">
                        <Badge
                          bg={msg.user === username ? 'primary' : 'secondary'}
                          className="mb-2"
                        >
                          {msg.user}
                        </Badge>
                        <div
                          className={`p-3 shadow-sm ${
                            msg.user === username 
                              ? 'bg-primary text-white rounded-start-4 rounded-top-4' 
                              : 'bg-white rounded-end-4 rounded-top-4'
                          }`}
                          style={{ maxWidth: '400px' }}
                        >
                          {msg.type === 'text' && <p className="mb-2">{msg.text}</p>}
                          {msg.type === 'image' && (
                            <div className="mb-2">
                              <img
                                src={msg.fileUrl}
                                alt={msg.text}
                                className="img-fluid"
                                style={{ maxHeight: '300px' }}
                              />
                              <p className="mb-0 mt-2 small">{msg.text}</p>
                            </div>
                          )}
                          {msg.type === 'video' && (
                            <div className="mb-2">
                              <video
                                src={msg.fileUrl}
                                controls
                                style={{ maxHeight: '300px' }}
                              />
                              <p className="mb-0 mt-2 small">{msg.text}</p>
                            </div>
                          )}
                          <small className={msg.user === username ? 'text-white-50' : 'text-muted'}>
                            {new Date(msg.timestamp).toLocaleTimeString()}
                          </small>
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
                <div className="border-top pt-3">
                  <div className="d-flex gap-2">
                    <Form.Control
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept="image/*,video/*"
                      style={{ display: 'none' }}
                      id="file-upload"
                    />
                    <Button
                      variant="outline-primary"
                      onClick={() => document.getElementById('file-upload')?.click()}
                      disabled={uploading}
                      className="d-flex align-items-center justify-content-center"
                      style={{ minWidth: '60px' }}
                    >
                      {uploading ? (
                        <span className="loading-spinner"></span>
                      ) : file ? (
                        <span>✓</span>
                      ) : (
                        <span>📎</span>
                      )}
                    </Button>
                    <Form.Control
                      type="text"
                      placeholder="输入消息..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      onKeyPress={handleKeyPress}
                      className="flex-grow-1"
                    />
                    <Button
                      variant="primary"
                      onClick={handleSendMessage}
                      disabled={!message.trim() && !file}
                      className="px-4"
                    >
                      发送
                    </Button>
                  </div>
                  {file && (
                    <div className="mt-2">
                      <small className="text-muted">
                        已选择: {file.name} ({(file.size / 1024).toFixed(2)} KB)
                      </small>
                    </div>
                  )}
                </div>
              </Card.Body>
            </Card>
          </Col>
          <Col md={3}>
            <Card className="h-100 shadow">
              <Card.Header className="bg-success text-white d-flex justify-content-between align-items-center">
                <h5 className="mb-0">👥 在线用户</h5>
                <Badge bg="light" text="dark">{users.length}</Badge>
              </Card.Header>
              <Card.Body className="overflow-auto" style={{ maxHeight: 'calc(100vh - 250px)' }}>
                {users.map((user) => (
                  <div 
                    key={user.id} 
                    className={`mb-2 p-3 rounded ${
                      user.name === username 
                        ? 'bg-primary bg-opacity-10 border border-primary' 
                        : 'bg-light'
                    }`}
                  >
                    <div className="d-flex align-items-center">
                      <div className="flex-grow-1">
                        <strong className={user.name === username ? 'text-primary' : ''}>
                          {user.name}
                        </strong>
                        {user.name === username && (
                          <Badge bg="primary" className="ms-2" style={{ fontSize: '0.7rem' }}>
                            你
                          </Badge>
                        )}
                      </div>
                      <div 
                        className="rounded-circle"
                        style={{ 
                          width: '10px', 
                          height: '10px', 
                          backgroundColor: '#4caf50',
                          boxShadow: '0 0 6px 2px rgba(76, 175, 80, 0.4)'
                        }}
                      />
                    </div>
                  </div>
                ))}
                {users.length === 0 && (
                  <div className="text-center text-muted py-4">
                    <p className="mb-0">暂无在线用户</p>
                  </div>
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    </div>
  );
}