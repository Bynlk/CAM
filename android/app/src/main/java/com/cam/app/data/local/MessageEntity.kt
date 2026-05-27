package com.cam.app.data.local

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "messages",
    foreignKeys = [
        ForeignKey(
            entity = AgentEntity::class,
            parentColumns = ["id"],
            childColumns = ["agentId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("agentId"), Index("timestamp"), Index("agentId", "timestamp")]
)
data class MessageEntity(
    @PrimaryKey val id: String,
    val agentId: String,
    val eventType: String,
    val content: String?,
    val toolName: String?,
    val toolInput: String?,
    val toolResult: String?,
    val timestamp: Long,
    val truncated: Boolean = false
)
