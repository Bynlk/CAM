package com.cam.app.data.remote.dto

import com.google.gson.annotations.SerializedName

data class AgentDto(
    val id: String,
    val name: String,
    val status: String,
    @SerializedName("project_path") val projectPath: String?,
    @SerializedName("last_heartbeat") val lastHeartbeat: Long,
    @SerializedName("created_at") val createdAt: Long?,
    @SerializedName("updated_at") val updatedAt: Long?
)

data class AgentListResponse(
    val agents: List<AgentDto>,
    val total: Int
)

data class MessageDto(
    val id: String,
    @SerializedName("agent_id") val agentId: String,
    @SerializedName("event_type") val eventType: String,
    val content: String?,
    @SerializedName("tool_name") val toolName: String?,
    @SerializedName("tool_input") val toolInput: String?,
    @SerializedName("tool_result") val toolResult: String?,
    val timestamp: Long,
    val truncated: Int = 0
)

data class MessageListResponse(
    val messages: List<MessageDto>,
    val hasMore: Boolean
)

data class RegisterAgentRequest(
    val id: String,
    val name: String,
    @SerializedName("projectPath") val projectPath: String?
)
