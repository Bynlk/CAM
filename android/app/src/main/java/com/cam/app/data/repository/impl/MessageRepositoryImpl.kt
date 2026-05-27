package com.cam.app.data.repository.impl

import com.cam.app.data.local.MessageDao
import com.cam.app.data.local.MessageEntity
import com.cam.app.data.remote.ApiService
import com.cam.app.data.repository.MessageRepository
import com.cam.app.domain.model.Message
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import javax.inject.Inject

class MessageRepositoryImpl @Inject constructor(
    private val messageDao: MessageDao,
    private val apiService: ApiService
) : MessageRepository {

    override fun getMessages(agentId: String): Flow<List<Message>> =
        messageDao.getMessagesByAgent(agentId).map { entities -> entities.map { it.toDomain() } }

    override suspend fun getMessagesBefore(agentId: String, before: Long, limit: Int): List<Message> =
        messageDao.getMessagesBefore(agentId, before, limit).map { it.toDomain() }

    override suspend fun insertMessage(message: Message) {
        messageDao.insertMessage(message.toEntity())
    }

    override suspend fun deleteMessagesForAgent(agentId: String) {
        messageDao.deleteMessagesForAgent(agentId)
    }

    private fun MessageEntity.toDomain() = Message(
        id = id,
        agentId = agentId,
        eventType = eventType,
        content = content,
        toolName = toolName,
        toolInput = toolInput,
        toolResult = toolResult,
        timestamp = timestamp,
        truncated = truncated
    )

    private fun Message.toEntity() = MessageEntity(
        id = id,
        agentId = agentId,
        eventType = eventType,
        content = content,
        toolName = toolName,
        toolInput = toolInput,
        toolResult = toolResult,
        timestamp = timestamp,
        truncated = truncated
    )
}
