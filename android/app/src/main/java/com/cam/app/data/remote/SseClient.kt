package com.cam.app.data.remote

import android.util.Log
import com.cam.app.data.remote.dto.MessageDto
import com.cam.app.data.remote.dto.AgentDto
import com.google.gson.Gson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.sse.EventSource
import okhttp3.sse.EventSourceListener
import okhttp3.sse.EventSources
import java.util.concurrent.TimeUnit

class SseClient(
    private val okHttpClient: OkHttpClient,
    private val gson: Gson
) {
    private val scope = CoroutineScope(Dispatchers.IO + Job())
    private var eventSource: EventSource? = null
    private var reconnectJob: Job? = null
    private var currentDelay = INITIAL_DELAY
    private var isRunning = false

    private val _messages = MutableSharedFlow<SseEvent>(extraBufferCapacity = 64)
    val messages = _messages.asSharedFlow()

    private val _agentUpdates = MutableSharedFlow<AgentDto>(extraBufferCapacity = 16)
    val agentUpdates = _agentUpdates.asSharedFlow()

    private val _connectionState = MutableSharedFlow<ConnectionState>(extraBufferCapacity = 4)
    val connectionState = _connectionState.asSharedFlow()

    fun connect(serverUrl: String, token: String, agentId: String? = null) {
        if (isRunning) return
        isRunning = true
        scope.launch {
            connectInternal(serverUrl, token, agentId)
        }
    }

    private suspend fun connectInternal(serverUrl: String, token: String, agentId: String?) {
        while (isRunning && scope.isActive) {
            try {
                _connectionState.emit(ConnectionState.CONNECTING)
                val url = buildString {
                    append(serverUrl.trimEnd('/'))
                    append("/api/stream")
                    if (agentId != null) append("?agentId=$agentId")
                }
                val request = Request.Builder()
                    .url(url)
                    .header("Authorization", "Bearer $token")
                    .build()
                val factory = EventSources.createFactory(okHttpClient)
                eventSource = factory.newEventSource(request, object : EventSourceListener() {
                    override fun onEvent(eventSource: EventSource, id: String?, type: String?, data: String) {
                        scope.launch {
                            try {
                                when (type) {
                                    "message" -> {
                                        val msg = gson.fromJson(data, MessageDto::class.java)
                                        _messages.emit(SseEvent.Message(msg))
                                    }
                                    "agent_update" -> {
                                        val agent = gson.fromJson(data, AgentDto::class.java)
                                        _agentUpdates.emit(agent)
                                    }
                                }
                            } catch (e: Exception) {
                                Log.e("SseClient", "Error parsing event: $data", e)
                            }
                        }
                    }

                    override fun onOpen(eventSource: EventSource, response: Response) {
                        currentDelay = INITIAL_DELAY
                        scope.launch { _connectionState.emit(ConnectionState.CONNECTED) }
                    }

                    override fun onClosed(eventSource: EventSource) {
                        scope.launch { _connectionState.emit(ConnectionState.DISCONNECTED) }
                    }

                    override fun onFailure(eventSource: EventSource, t: Throwable?, response: Response?) {
                        Log.w("SseClient", "SSE failure: ${t?.message}")
                        scope.launch { _connectionState.emit(ConnectionState.DISCONNECTED) }
                    }
                })
                // Wait until disconnected
                while (isRunning && scope.isActive) {
                    delay(1000)
                    if (eventSource == null) break
                }
            } catch (e: Exception) {
                Log.e("SseClient", "Connection error", e)
            }
            if (!isRunning) break
            _connectionState.emit(ConnectionState.RECONNECTING)
            delay(currentDelay)
            currentDelay = (currentDelay * 2).coerceAtMost(MAX_DELAY)
        }
    }

    fun disconnect() {
        isRunning = false
        eventSource?.cancel()
        eventSource = null
        reconnectJob?.cancel()
    }

    sealed class SseEvent {
        data class Message(val dto: MessageDto) : SseEvent()
    }

    enum class ConnectionState {
        CONNECTING, CONNECTED, DISCONNECTED, RECONNECTING
    }

    companion object {
        private const val INITIAL_DELAY = 1000L
        private const val MAX_DELAY = 30000L
    }
}
