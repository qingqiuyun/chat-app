import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { Server as SocketIOServer } from 'socket.io';

const dev = process.env.NODE_ENV !== 'production';
const hostname = 'localhost';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev, hostname, port });
const handler = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url!, true);
      await handler(req, res, parsedUrl);
    } catch (err) {
      console.error('Error occurred handling', req.url, err);
      res.statusCode = 500;
      res.end('internal server error');
    }
  });

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  const users = new Map<string, { id: string; name: string }>();

  io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join', (username: string) => {
      const user = { id: socket.id, name: username };
      users.set(socket.id, user);
      
      io.emit('users', Array.from(users.values()));
      socket.broadcast.emit('user-joined', user);
      
      console.log(`${username} joined the chat`);
    });

    socket.on('message', (msg: any) => {
      io.emit('message', msg);
    });

    socket.on('disconnect', () => {
      const user = users.get(socket.id);
      if (user) {
        users.delete(socket.id);
        io.emit('users', Array.from(users.values()));
        io.emit('user-left', socket.id);
        console.log(`${user.name} left the chat`);
      }
    });
  });

  httpServer
    .once('error', (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      console.log(`> Ready on http://${hostname}:${port}`);
    });
});