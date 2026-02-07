import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";

import config, { validateConfig } from "./config/index.js";
import logger from "./lib/logger.js";
import { connectDatabase, isDatabaseConnected } from "./lib/database.js";
import { setupDesktopAgentHandlers } from "./handlers/desktopAgent.js";
import { setupWebClientHandlers } from "./handlers/webClient.js";
import { verifyToken, isAuth0Configured } from "./middleware/auth.js";
import { User, DesktopAgent } from "./models/index.js";
import {
    conversationsRouter,
    usersRouter,
    filesRouter,
    createTwilioRoutes,
    contactsRouter,
    analyzeRouter,
    transcribeRouter,
} from "./routes/index.js";
import type {
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData,
} from "./types/index.js";

async function main() {
    // Validate configuration
    validateConfig();

    // Create Express app
    const app = express();
    const httpServer = createServer(app);

    // Middleware
    app.use(
        cors({
            origin: config.corsOrigins,
            methods: ["GET", "POST", "PATCH", "DELETE"],
            credentials: true,
        }),
    );
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    // Create Socket.IO server
    const io = new Server<
        ClientToServerEvents,
        ServerToClientEvents,
        InterServerEvents,
        SocketData
    >(httpServer, {
        cors: {
            origin: config.corsOrigins,
            methods: ["GET", "POST"],
            credentials: true,
        },
        pingTimeout: 60000,
        pingInterval: 25000,
    });

    // Connect to database FIRST before setting up routes and socket handlers
    // This ensures MongoDB is ready before any client connections are processed
    try {
        await connectDatabase();
    } catch (error) {
        logger.error("Failed to connect to database", error);
        process.exit(1);
    }

    // REST API routes
    app.use("/api/conversations", conversationsRouter);
    app.use("/api/users", usersRouter);
    app.use("/api/files", filesRouter);
    app.use("/api/twilio", createTwilioRoutes(io));
    app.use("/api/contacts", contactsRouter);
    app.use("/api/analyze", analyzeRouter);
    app.use("/api/transcribe", transcribeRouter);

    // Health check endpoint
    app.get("/health", (req, res) => {
        res.json({
            status: "ok",
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
        });
    });

    // Socket.IO connection handler with JWT authentication
    io.use(async (socket, next) => {
        try {
            // Skip auth for desktop agents (they use agent credentials)
            const isDesktopAgent = socket.handshake.auth?.type === "desktop";
            if (isDesktopAgent) {
                socket.data.type = "desktop";
                return next();
            }

            // Check if Auth0 is configured
            if (!isAuth0Configured()) {
                logger.warn(
                    "Auth0 not configured - allowing unauthenticated socket connection",
                );
                socket.data.type = "web";
                return next();
            }

            // Extract token from auth or query
            const token =
                socket.handshake.auth?.token || socket.handshake.query?.token;

            if (!token || typeof token !== "string") {
                return next(new Error("Authentication required"));
            }

            // Verify JWT token
            const payload = await verifyToken(token);

            if (!payload || !payload.sub) {
                return next(new Error("Invalid token"));
            }

            // Check if database is available before querying
            if (!isDatabaseConnected()) {
                logger.warn(
                    "Database unavailable - allowing authenticated socket without user lookup",
                );
                // Use auth0Id as userId fallback when database is unavailable
                socket.data.userId = payload.sub as string;
                socket.data.auth0Id = payload.sub as string;
                socket.data.type = "web";
                return next();
            }

            // Find or create user by auth0Id
            let user = await User.findOne({ auth0Id: payload.sub }).lean();

            if (!user) {
                // Create user from token claims
                const newUser = new User({
                    auth0Id: payload.sub,
                    email: payload.email || `${payload.sub}@placeholder.com`,
                    name: payload.name || "User",
                    picture: payload.picture,
                });
                await newUser.save();
                user = await User.findOne({ auth0Id: payload.sub }).lean();
                logger.info("Created user from socket connection", {
                    auth0Id: payload.sub,
                });
            }

            if (!user) {
                return next(new Error("Failed to create or find user"));
            }

            // Attach user info to socket
            socket.data.userId = user._id.toString();
            socket.data.auth0Id = payload.sub as string;
            socket.data.type = "web";

            logger.info(`Socket authenticated for user: ${user._id}`);
            next();
        } catch (error) {
            const errorMessage =
                error instanceof Error ? error.message : String(error);
            logger.error("Socket authentication error", {
                errorMessage,
                stack: error instanceof Error ? error.stack : undefined,
            });
            next(new Error("Authentication failed"));
        }
    });

    io.on("connection", async (socket) => {
        logger.info(`Client connected: ${socket.id}`, {
            userId: socket.data.userId,
            type: socket.data.type,
        });

        // Auto-join user room for authenticated web clients
        if (socket.data.type === "web" && socket.data.userId) {
            socket.join(`user:${socket.data.userId}`);
            logger.info(
                `Web client auto-joined room: user:${socket.data.userId}`,
            );

            // Send current agent status to newly connected web client
            if (isDatabaseConnected()) {
                try {
                    const agents = await DesktopAgent.find({
                        userId: socket.data.userId,
                    });
                    for (const agent of agents) {
                        socket.emit("agent_status", {
                            id: agent.agentId,
                            userId: agent.userId.toString(),
                            computerName: agent.computerName,
                            status: agent.status,
                            lastSeen: agent.lastSeen.toISOString(),
                            capabilities: agent.capabilities,
                            systemInfo: agent.systemInfo,
                        });
                    }
                } catch (error) {
                    logger.error(
                        "Failed to fetch agents for new web client",
                        error,
                    );
                }
            }
        }

        // If authenticated web client, join user room and send agent status
        if (socket.data.userId && socket.data.type === "web") {
            socket.join(`user:${socket.data.userId}`);
            logger.info(`Web client joined room: user:${socket.data.userId}`);

            // Send existing agent status if available
            if (isDatabaseConnected()) {
                const agents = await DesktopAgent.find({
                    userId: socket.data.userId,
                });
                for (const agent of agents) {
                    socket.emit("agent_status", {
                        id: agent.agentId,
                        userId: agent.userId.toString(),
                        computerName: agent.computerName,
                        status: agent.status,
                        lastSeen: agent.lastSeen.toISOString(),
                        capabilities: agent.capabilities,
                        systemInfo: agent.systemInfo,
                    });
                }
            }
        }

        // Set up handlers for both types
        setupDesktopAgentHandlers(io, socket);
        setupWebClientHandlers(io, socket);

        socket.on("disconnect", (reason) => {
            logger.info(`Client disconnected: ${socket.id} (${reason})`);
        });

        socket.on("error", (error) => {
            logger.error(`Socket error: ${socket.id}`, error);
        });
    });

    // Start server
    httpServer.listen(config.port, () => {
        logger.info(`
╔═══════════════════════════════════════════════════════╗
║                                                       ║
║   🤖 Friday server started                            ║
║   🤖 alfr3d server started                            ║
║                                                       ║
║   HTTP:      http://localhost:${config.port.toString().padEnd(24)}║
║   WebSocket: ws://localhost:${config.port.toString().padEnd(26)}║
║   Mode:      ${config.nodeEnv.padEnd(42)}║
║                                                       ║
╚═══════════════════════════════════════════════════════╝
    `);
    });

    // Graceful shutdown
    process.on("SIGTERM", () => {
        logger.info("SIGTERM received, shutting down...");
        httpServer.close(() => {
            logger.info("Server closed");
            process.exit(0);
        });
    });

    process.on("SIGINT", () => {
        logger.info("SIGINT received, shutting down...");
        httpServer.close(() => {
            logger.info("Server closed");
            process.exit(0);
        });
    });
}

main().catch((error) => {
    logger.error("Failed to start server", error);
    process.exit(1);
});
