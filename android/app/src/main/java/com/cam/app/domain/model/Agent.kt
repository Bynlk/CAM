package com.cam.app.domain.model

import androidx.compose.runtime.Stable

@Stable
data class Agent(
    val id: String,
    val name: String,
    val status: AgentStatus,
    val projectPath: String?,
    val lastHeartbeat: Long,
    val createdAt: Long = System.currentTimeMillis()
)

enum class AgentStatus {
    IDLE, RUNNING, RETRYING, COMPLETED, ERROR
}
