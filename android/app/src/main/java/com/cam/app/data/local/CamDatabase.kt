package com.cam.app.data.local

import androidx.room.Database
import androidx.room.RoomDatabase

@Database(
    entities = [AgentEntity::class, MessageEntity::class],
    version = 1,
    exportSchema = false
)
abstract class CamDatabase : RoomDatabase() {
    abstract fun agentDao(): AgentDao
    abstract fun messageDao(): MessageDao
}
