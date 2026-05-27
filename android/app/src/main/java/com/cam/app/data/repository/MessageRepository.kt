package com.cam.app.data.repository

import com.cam.app.domain.model.Message
import kotlinx.coroutines.flow.Flow

interface MessageRepository {
    fun getMessages(agentId: String): Flow<List<Message>>
    suspend fun getMessagesBefore(agentId: String, before: Long, limit: Int = 50): List<Message>
    suspend fun insertMessage(message: Message)
    suspend fun deleteMessagesForAgent(agentId: String)
}
