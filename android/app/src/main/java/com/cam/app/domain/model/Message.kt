package com.cam.app.domain.model

import androidx.compose.runtime.Stable

@Stable
data class Message(
    val id: String,
    val agentId: String,
    val eventType: String,
    val content: String?,
    val toolName: String?,
    val toolInput: String?,
    val toolResult: String?,
    val timestamp: Long,
    val truncated: Boolean = false
)
